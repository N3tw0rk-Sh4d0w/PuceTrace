#!/usr/bin/env python3
"""Local AVR C compiler and static web server. Requires avr-gcc and avr-binutils."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import re
import shutil
import subprocess
import tempfile
import os

ROOT = Path(__file__).resolve().parent
TOOLS = ("avr-gcc", "avr-objcopy", "avr-objdump", "avr-size")
MAX_SOURCE = 48000

def command(args, cwd):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True,
                          timeout=15, env={**os.environ, "LC_ALL": "C"})

def compile_source(source, optimization="-Os"):
    if optimization not in ("-O0", "-Og", "-Os", "-O2", "-O3"):
        raise ValueError("Niveau d’optimisation inconnu.")
    missing = [name for name in TOOLS if not shutil.which(name)]
    if missing:
        raise ValueError("Outils absents : " + ", ".join(missing) + ". Installez avr-gcc, avr-libc et binutils-avr.")
    if not isinstance(source, str) or len(source) > MAX_SOURCE:
        raise ValueError("Le programme doit contenir au maximum 48 000 caractères.")
    with tempfile.TemporaryDirectory(prefix="atelier-avr-") as directory:
        path = Path(directory)
        (path / "programme.c").write_text(source, encoding="utf-8")
        result = command(["avr-gcc", "-mmcu=atmega328p", "-DF_CPU=16000000UL",
                          "-std=gnu11", optimization, "-g", "-Wall", "-Wextra",
                          "programme.c", "-o", "programme.elf", "-lm"], directory)
        if result.returncode:
            raise ValueError(result.stderr.replace(str(path), "programme"))
        for args in [
            ["avr-objcopy", "-O", "binary", "-j", ".text", "-j", ".data", "programme.elf", "flash.bin"],
            ["avr-objcopy", "-O", "ihex", "-R", ".eeprom", "programme.elf", "programme.hex"],
        ]:
            out = command(args, directory)
            if out.returncode:
                raise ValueError(out.stderr)
        dis = command(["avr-objdump", "-d", "-l", "programme.elf"], directory).stdout
        instructions, line = {}, None
        for row in dis.splitlines():
            mark = re.search(r"programme\.c:(\d+)", row)
            if mark:
                line = int(mark.group(1))
                continue
            if re.search(r"^\s*[0-9a-f]+ <.*>:$", row):
                line = None
            match = re.match(r"^\s*([0-9a-f]+):\s+((?:[0-9a-f]{2}\s+)+)\s*([a-z][a-z0-9.]*)\s*(.*)$", row)
            if match:
                addr, raw, op, operands = match.groups()
                instructions[str(int(addr, 16))] = {
                    "bytes": raw.split(), "op": op, "args": operands.strip(),
                    "line": line
                }
        image = (path / "flash.bin").read_bytes()
        if len(image) > 32768:
            raise ValueError("Le programme dépasse les 32 Ko de Flash.")
        size_out = command(["avr-size", "programme.elf"], directory)
        fields = size_out.stdout.splitlines()[-1].split()
        ram = int(fields[1]) + int(fields[2])
        return {"ram": ram, "optimization": optimization, "flash": list(image), "instructions": instructions,
                "hex": (path / "programme.hex").read_text(),
                "warnings": result.stderr.replace(str(path), "programme"),
                "size": len(image)}

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def reply(self, status, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/compile":
            self.reply(404, {"error": "Adresse inconnue."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_SOURCE * 6:
                raise ValueError("Requête trop grande ou vide.")
            data = json.loads(self.rfile.read(length))
            self.reply(200, compile_source(data.get("source"), data.get("optimization", "-Os")))
        except (ValueError, TypeError, KeyError, subprocess.TimeoutExpired, OSError) as error:
            self.reply(400, {"error": str(error)})

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    print(f"Atelier AVR : http://127.0.0.1:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
