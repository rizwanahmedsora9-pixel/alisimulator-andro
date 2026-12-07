#!/usr/bin/env python3
"""Headless stdin/stdout JSON bridge matching tv_gui.py's real AliMipsSimulator (Unicorn)."""
import json
import os
import queue
import re
import sys
import threading
import time

EXTRA_SITE = os.environ.get("ALISIM_PY_SITE", "/tmp/alisim-py")
SRC_DIR = os.environ.get("ALISIM_SRC_DIR", "/tmp/alisim-extracted/alisim portable 3/src")
if os.path.isdir(EXTRA_SITE) and EXTRA_SITE not in sys.path:
    sys.path.insert(0, EXTRA_SITE)
if os.path.isdir(SRC_DIR) and SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

import numpy as np
from PIL import Image

import hw102_workaround
from front_panel import make_panel
from simulator import AliMipsSimulator, flash_size_for
from uc_const import UC_MIPS_REG_GP, UC_MIPS_REG_PC

OUT_LOCK = threading.Lock()
CMD_QUEUE: "queue.Queue[dict]" = queue.Queue()
FRAME_OUT_PATH = os.environ.get("ALISIM_FRAME_PATH", "/tmp/alisim_live_frame.png")

REFRESH_S = 1.2
CPU_OSD_REFRESH_S = 2.5
ANSI_ESCAPE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


def emit(obj: dict) -> None:
    line = json.dumps(obj, ensure_ascii=False)
    with OUT_LOCK:
        sys.stdout.write(line + "\n")
        sys.stdout.flush()


def stdin_reader() -> None:
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        try:
            CMD_QUEUE.put(json.loads(raw))
        except Exception as exc:
            emit({"type": "error", "message": f"Invalid command JSON: {exc}"})
    CMD_QUEUE.put({"cmd": "quit"})


def read_hw102_diag(sim) -> tuple[str, str]:
    try:
        gp = sim.mu.reg_read(UC_MIPS_REG_GP) & 0xFFFFFFFF
        gate_val = int.from_bytes(sim.peek(gp - hw102_workaround.HW102_GATE_GP_OFFSET, 4), "little")
        prof_val = int.from_bytes(sim.peek(gp - 0x73D8, 4), "little")
        prof_str = f"0x{prof_val:04x}" if prof_val <= 0xFFFF else f"0x{prof_val:08x}"
        return prof_str, f"{gate_val:08x}"
    except Exception:
        return "0x0000", "00000000"


def read_panel_digits(panel) -> list[int]:
    if panel is None:
        return [0, 0, 0, 0]
    try:
        digs = getattr(panel, "digits", None)
        if digs is not None:
            out = [int(d) & 0xFF for d in list(digs)[:4]]
            while len(out) < 4:
                out.append(0)
            return out
    except Exception:
        pass
    return [0, 0, 0, 0]


def read_panel_text(panel) -> str:
    if panel is None:
        return "    "
    try:
        txt = getattr(panel, "text", None)
        if callable(txt):
            return str(txt())[:4].ljust(4)
        if isinstance(txt, str):
            return txt[:4].ljust(4)
    except Exception:
        pass
    return "    "


def load_bg_array(bg_path: str | None) -> np.ndarray | None:
    if not bg_path or not os.path.isfile(bg_path):
        return None
    try:
        img = Image.open(bg_path).convert("RGB")
        if img.size != (1280, 720):
            img = img.resize((1280, 720), Image.Resampling.BILINEAR)
        return np.asarray(img, dtype=np.uint8)
    except Exception:
        return None


def write_png_from_rgb(rgb: np.ndarray, bg_arr: np.ndarray | None) -> tuple[bool, int]:
    try:
        if rgb is None or rgb.size == 0 or rgb.ndim != 3 or rgb.shape[2] < 3:
            return False, 0
        raw = rgb[:, :, :3]
        non_black = int(np.count_nonzero(np.any(raw > 2, axis=2)))
        if bg_arr is not None and bg_arr.shape == raw.shape:
            # Exact pure-black colorkey so firmware OSD panels remain 100% opaque
            mask = np.any(raw > 2, axis=2, keepdims=True)
            out = np.where(mask, raw, bg_arr)
        else:
            out = raw
        img = Image.fromarray(out, mode="RGB")
        tmp = FRAME_OUT_PATH + ".tmp"
        img.save(tmp, format="PNG", optimize=False, compress_level=1)
        os.replace(tmp, FRAME_OUT_PATH)
        return True, non_black
    except Exception as exc:
        emit({"type": "uart", "text": f"[frame] {exc}"})
        return False, 0


def main() -> None:
    t = threading.Thread(target=stdin_reader, daemon=True)
    t.start()

    sim = None
    panel = None
    panel_keys: list[dict] = []
    panel_desc = ""
    hw102_profile_active = False
    is_hw102 = False
    ir_override = "auto"
    gate_fallback = False
    signal_on = False
    use_bg = False
    bg_path = ""
    bg_arr: np.ndarray | None = None
    last_raw_rgb: np.ndarray | None = None

    uart_buf: list[str] = []
    recent_uart = ""
    frame_seq = 0
    loaded_file = ""
    chip_tag = ""
    app_running = False
    shown_ops = -1
    shown_at = 0.0
    last_ops = 0
    last_status_at = 0.0
    note = ""
    wall_t0 = 0.0
    deadline_retries = 0

    def flush_uart() -> None:
        nonlocal recent_uart
        if not uart_buf:
            return
        text = "".join(uart_buf)
        uart_buf.clear()
        recent_uart = (recent_uart + text)[-800:]
        cleaned = ANSI_ESCAPE.sub("", text)
        for line in cleaned.splitlines():
            printable = "".join(ch if 32 <= ord(ch) < 127 else " " for ch in line).strip()
            if printable:
                emit({"type": "uart", "text": printable[:240]})

    def send_status(state_name: str, msg: str, force_capture: bool = False) -> None:
        nonlocal frame_seq, last_raw_rgb, last_status_at
        vtime = 0.0
        ge_ops = 0
        otp_reads = 0
        pc_hex = "0x00000000"
        gp_hex = "0x00000000"
        ir_prof = "0x0000"
        gate_hex = "00000000"
        queued_irc = 0
        if sim is not None:
            try:
                vtime = round(float(sim._vtime()), 2)
                ge_ops = int(getattr(sim, "ge_ops", 0))
                otp = getattr(sim.chip, "otp", None)
                otp_reads = int(getattr(otp, "reads", 0)) if otp is not None else 0
                pc_hex = f"0x{(sim.mu.reg_read(UC_MIPS_REG_PC) & 0xFFFFFFFF):08X}"
                gp_hex = f"0x{(sim.mu.reg_read(UC_MIPS_REG_GP) & 0xFFFFFFFF):08X}"
                queued_irc = len(getattr(sim, "_irc_frames", ()))
                if is_hw102 or hw102_profile_active:
                    ir_prof, gate_hex = read_hw102_diag(sim)
                else:
                    ir_prof = str(getattr(sim, "ir_coding", "auto"))
            except Exception:
                pass
            if force_capture:
                try:
                    arr = sim.capture_screen()
                    if arr is not None and arr.size > 0:
                        last_raw_rgb = np.asarray(arr, dtype=np.uint8).copy()
                        ok, non_black = write_png_from_rgb(last_raw_rgb, bg_arr if use_bg else None)
                        if ok and (non_black > 0 or frame_seq > 0):
                            frame_seq += 1
                except Exception as exc:
                    emit({"type": "uart", "text": f"[capture] {exc}"})
        last_status_at = time.time()
        emit({
            "type": "status",
            "state": state_name,
            "message": msg,
            "file": loaded_file,
            "chip": chip_tag,
            "vtime": vtime,
            "geOps": ge_ops,
            "otpReads": otp_reads,
            "pc": pc_hex,
            "gp": gp_hex,
            "irProfile": ir_prof,
            "gate": gate_hex,
            "panelText": read_panel_text(panel),
            "panelDigits": read_panel_digits(panel),
            "panelDesc": panel_desc,
            "panelKeys": panel_keys,
            "signalOn": signal_on,
            "useBg": use_bg,
            "frameSeq": frame_seq,
            "queuedKeys": queued_irc,
        })

    emit({"type": "ready"})

    while True:
        # Drain pending commands without blocking while emulation is running
        try:
            while True:
                cmd = CMD_QUEUE.get_nowait() if sim is not None else CMD_QUEUE.get(timeout=0.15)
                op = cmd.get("cmd")
                if op == "quit":
                    return
                if op == "stop":
                    sim = None
                    panel = None
                    panel_keys = []
                    panel_desc = ""
                    last_raw_rgb = None
                    loaded_file = ""
                    chip_tag = ""
                    app_running = False
                    note = ""
                    send_status("stopped", "Unicorn stopped")
                    continue
                if op == "bg":
                    use_bg = bool(cmd.get("useBg", False))
                    new_bg_path = str(cmd.get("bgPath", "") or "")
                    if new_bg_path and new_bg_path != bg_path:
                        bg_path = new_bg_path
                        bg_arr = load_bg_array(bg_path)
                    elif use_bg and bg_arr is None and bg_path:
                        bg_arr = load_bg_array(bg_path)
                    if last_raw_rgb is not None:
                        ok, _ = write_png_from_rgb(last_raw_rgb, bg_arr if use_bg else None)
                        if ok:
                            frame_seq += 1
                    state_now = "ready" if app_running else ("booting" if sim is not None else "stopped")
                    send_status(state_now, f"{'Colorkey MenuBackground ON' if use_bg else 'Raw GMA framebuffer (black background)'}")
                    continue
                if op == "config":
                    ir_val = str(cmd.get("irCoding", ir_override))
                    if ir_val in ("auto", "ext00", "nec"):
                        ir_override = ir_val
                    if "gateFallback" in cmd:
                        gate_fallback = bool(cmd.get("gateFallback"))
                    note = f"IR={ir_override}" + (" · HW102 gate fallback ON" if gate_fallback else "")
                    if sim is not None:
                        send_status("ready" if app_running else "booting", note)
                    continue
                if op == "signal":
                    signal_on = bool(cmd.get("on", False))
                    if sim is not None:
                        try:
                            sim.set_signal(signal_on)
                            if signal_on:
                                sim.attach_mux()
                                note = "Signal + TS mux ON"
                            else:
                                sim.attach_tuner()
                                note = "Signal OFF"
                        except Exception as exc:
                            note = f"Signal toggle error: {exc}"
                        send_status("ready" if app_running else "booting", note)
                    continue
                if op == "uart_send":
                    line_txt = str(cmd.get("text", ""))
                    if sim is not None and line_txt:
                        try:
                            payload = line_txt if line_txt.endswith("\n") else (line_txt + "\r\n")
                            sim.setUartReceiveData(payload.encode("latin-1", "replace"))
                            note = f"UART <- {line_txt.strip()!r}"
                            emit({"type": "uart", "text": f"> {line_txt.strip()}"})
                        except Exception as exc:
                            note = f"UART send error: {exc}"
                        send_status("ready" if app_running else "booting", note)
                    continue
                if op == "panel_key":
                    code = cmd.get("code")
                    if panel is not None and code is not None and hasattr(panel, "press_key"):
                        try:
                            panel.press_key(code)
                            note = f"Panel key {code}"
                        except Exception as exc:
                            note = f"Panel key error: {exc}"
                        send_status("ready" if app_running else "booting", note)
                    continue
                if op == "load":
                    path = str(cmd.get("path", ""))
                    chip_sel = str(cmd.get("chip", "Auto") or "Auto")
                    chip_arg = None if chip_sel in ("", "Auto", "auto") else chip_sel
                    gate_fallback = bool(cmd.get("gateFallback", False))
                    ir_val = str(cmd.get("irCoding", "auto"))
                    ir_override = ir_val if ir_val in ("auto", "ext00", "nec") else "auto"
                    signal_on = bool(cmd.get("signal", False))
                    use_bg = bool(cmd.get("useBg", False))
                    bg_path = str(cmd.get("bgPath", "") or "")
                    bg_arr = load_bg_array(bg_path) if bg_path else None
                    last_raw_rgb = None
                    uart_buf.clear()
                    recent_uart = ""
                    note = ""
                    app_running = False
                    shown_ops = -1
                    shown_at = 0.0
                    last_ops = 0

                    if not path or not os.path.isfile(path):
                        emit({"type": "error", "message": f"Firmware file not found: {path}"})
                        continue
                    loaded_file = os.path.basename(path)
                    try:
                        panel, raw_pkeys, panel_desc = make_panel(path, log_handler=lambda _m: None)
                        panel.dump_enabled = False
                        panel_keys = [{"label": str(lbl), "code": int(code)} for (lbl, code) in raw_pkeys]
                    except Exception:
                        panel = None
                        panel_keys = []
                        panel_desc = ""

                    try:
                        sim = AliMipsSimulator(rom_size=flash_size_for(path), log_handler=lambda _m: None)
                        sim.lzma_insns_per_byte = 0
                        # Prevent 0.2ms wall-clock deadline stalls when container CPU is throttled
                        sim.min_slice_us = 5000
                        sim.async_stop_margin_us = 10000
                        deadline_retries = 0
                        sim.setSPIDump(False)
                        sim.setI2CDump(False)
                        sim.setUartHandler(lambda ch: uart_buf.append(ch if isinstance(ch, str) else chr(ch & 0xFF)))
                        if panel is not None and hasattr(panel, "on_gpio_write"):
                            sim.setGpioHandler(panel.on_gpio_write)
                        sim.loadFile(path, chip=chip_arg)
                        is_hw102 = bool(hw102_workaround.is_hw102_image(path))
                        hw102_profile_active = bool(hw102_workaround.install_hw102_ir_profile(sim))
                        if signal_on:
                            sim.set_signal(True)
                            sim.attach_mux()
                        else:
                            sim.attach_tuner()
                        chip_id = int.from_bytes(sim._mmio_view[2:4], "little")
                        chip_name = getattr(sim.chip, "name", type(sim.chip).__name__)
                        chip_tag = f"{chip_name} (0x{chip_id:04X})"
                        wall_t0 = time.time()
                        send_status("booting", f"Booting {loaded_file} [{chip_tag}]...")
                    except Exception as exc:
                        sim = None
                        emit({"type": "error", "message": f"Load failed ({loaded_file}): {exc}"})
                    continue
                if op == "key":
                    key_name = str(cmd.get("key", "")).strip().upper()
                    if key_name and sim is not None:
                        try:
                            if is_hw102 and gate_fallback:
                                gate_info = hw102_workaround.apply_input_workaround(sim)
                                if not gate_info or not gate_info.get("ok"):
                                    reason = gate_info.get("reason", "input gate could not be cleared") if gate_info else "HW102 fingerprint mismatch"
                                    note = f"HW102 gate fallback: {reason}; {key_name} not sent"
                                    send_status("ready" if app_running else "booting", note)
                                    continue
                            coding = None if ir_override == "auto" else ir_override
                            if hw102_profile_active and coding is None:
                                coding = hw102_workaround.HW102_IR_CODING
                            res = sim.press_key(key_name, coding=coding)
                            if isinstance(res, tuple) and len(res) >= 2:
                                a, c = res[0], res[1]
                                used = coding or getattr(sim, "ir_coding", "auto")
                                note = f"key {key_name} ({used} 0x{a:02X}/0x{c:02X})"
                            else:
                                note = f"key {key_name} queued"
                        except Exception as exc:
                            note = f"key {key_name}: {exc}"
                        send_status("ready" if app_running else "booting", note)
                    continue
        except queue.Empty:
            pass

        if sim is None:
            continue

        # Run MIPS32-LE slice matching tv_gui.py (unthrottled during boot for speed)
        w0 = time.time()
        v0 = float(sim._vtime())
        try:
            if not app_running:
                sim.run(max_instructions=sim.instruction_count + 2_000_000)
            else:
                sim.run(max_instructions=sim.instruction_count + 2_000_000, max_vtime=v0 + 0.25)
            deadline_retries = 0
        except Exception as exc:
            err_str = str(exc)
            if "stop_reason='deadline'" in err_str and deadline_retries < 12:
                deadline_retries += 1
                try:
                    sim.min_slice_us = min(25_000, int(getattr(sim, "min_slice_us", 5000)) + 2500)
                    sim.async_stop_margin_us = max(15_000, sim.min_slice_us * 2)
                    sim.step()
                    time.sleep(0.01)
                    note = f"host CPU busy (slice {sim.min_slice_us // 1000}ms)"
                    continue
                except Exception:
                    pass
            flush_uart()
            elapsed = time.time() - wall_t0
            send_status("halted", f"{elapsed:.0f}s [{chip_tag}] CPU halted: {exc}", force_capture=True)
            sim = None
            continue

        flush_uart()

        if app_running:
            ahead = (float(sim._vtime()) - v0) - (time.time() - w0)
            if ahead > 0 and CMD_QUEUE.empty() and len(getattr(sim, "_irc_frames", ())) == 0:
                time.sleep(min(ahead, 0.12))

        now = time.time()
        ge_now = int(getattr(sim, "ge_ops", 0))
        drawing = ge_now != last_ops
        ge_ready = ge_now != shown_ops and (not drawing or (now - shown_at) >= REFRESH_S)
        cpu_osd_ready = (
            ge_now == 0
            and int(getattr(sim, "instruction_count", 0)) >= 2_000_000
            and (now - shown_at) >= CPU_OSD_REFRESH_S
        )

        if not app_running:
            if "Application version" in recent_uart or ge_now > 0:
                app_running = True

        captured = False
        if ge_ready or cpu_osd_ready:
            shown_ops = ge_now
            shown_at = now
            try:
                arr = sim.capture_screen()
                if arr is not None and arr.size > 0:
                    last_raw_rgb = np.asarray(arr, dtype=np.uint8).copy()
                    ok, non_black = write_png_from_rgb(last_raw_rgb, bg_arr if use_bg else None)
                    if ok and (non_black > 0 or ge_now > 0):
                        frame_seq += 1
                        captured = True
            except Exception as exc:
                note = f"capture: {exc}"

        last_ops = ge_now

        if captured or (now - last_status_at) >= 0.9:
            vt = float(sim._vtime())
            elapsed = now - wall_t0
            queued_irc = len(getattr(sim, "_irc_frames", ()))
            phase = "running" if app_running else "booting"
            parts = [f"{elapsed:.0f}s · vtime {vt:.1f}s · {chip_tag} · {phase} · GE {ge_now}"]
            if queued_irc > 0:
                parts.append(f"+{queued_irc} queued")
            if note:
                parts.append(note)
            send_status("ready" if app_running else "booting", " · ".join(parts), force_capture=False)


if __name__ == "__main__":
    main()
