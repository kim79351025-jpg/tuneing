#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
튠잉 분리 도우미 (내 컴퓨터에서만 동작)

튠잉 곡 연습 페이지가 보낸 솔로 구간(wav)을 BS-RoFormer-SW(6스템) 모델로
기타·베이스·보컬·드럼·피아노·기타(other)로 나누고, 요청한 악기 소리만 돌려줍니다.
소리는 이 컴퓨터 안에서만 처리되고 끝나면 바로 지워집니다.

준비 (맥 터미널에서 한 번만):
    python3 -m pip install bs-roformer-infer

실행:
    python3 tuneing_sep.py
첫 실행 때 모델(약 700MB)을 자동으로 받습니다. "준비 완료"가 뜨면 사이트에서 쓰면 됩니다.
끄려면 이 터미널 창에서 Ctrl + C.

모델 라이선스: BS-RoFormer-SW 가중치는 CC BY-NC-SA 4.0 (비상업적 사용만 가능).
"""
import glob
import json
import os
import shutil
import site
import subprocess
import sys
import tempfile
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

PORT = int(os.environ.get("TUNEING_PORT", "8765"))
MOCK = os.environ.get("TUNEING_MOCK") == "1"  # 개발용: 모델 없이 받은 소리를 그대로 돌려줌
MAX_BYTES = 40 * 1024 * 1024
MAX_ALL = 160 * 1024 * 1024  # 스튜디오: 곡 전체 (16bit 스테레오 약 8분)
ALLOWED_ORIGINS = {"https://kim79351025-jpg.github.io", "null"}
STEMS = ("guitar", "bass", "vocals", "drums", "piano", "other")

state = {"status": "starting", "message": "준비 중", "model": "BS-RoFormer-SW (6 stems)"}
job_lock = threading.Lock()


def log(msg):
    print(time.strftime("[%H:%M:%S] ") + msg, flush=True)


def find_cli():
    names = ["bs-roformer-infer"]
    cands = [shutil.which(n) for n in names]
    bindirs = [os.path.dirname(sys.executable)]
    try:
        bindirs.append(os.path.join(site.getuserbase(), "bin"))
    except Exception:
        pass
    for d in bindirs:
        for n in names:
            cands.append(os.path.join(d, n))
    for c in cands:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    return None


CLI = None if MOCK else find_cli()


def write_silence(path, seconds=1.0, sr=44100):
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(b"\x00\x00\x00\x00" * int(sr * seconds))


def run_separation(in_wav, stem):
    """in_wav를 분리해서 stem 파일 경로와 임시 폴더를 돌려줌"""
    work = tempfile.mkdtemp(prefix="tuneing_")
    in_dir = os.path.join(work, "in")
    out_dir = os.path.join(work, "out")
    os.makedirs(in_dir)
    os.makedirs(out_dir)
    src = os.path.join(in_dir, "clip.wav")
    shutil.copy(in_wav, src)
    if MOCK:
        return src, work
    cmd = [CLI, "--input_folder", in_dir, "--store_dir", out_dir, "--device", "cpu"]
    log("분리 시작: " + " ".join(cmd))
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
    if p.returncode != 0:
        tail = (p.stderr or p.stdout or "")[-1500:]
        raise RuntimeError("bs-roformer-infer 실행 실패:\n" + tail)
    files = [f for f in glob.glob(os.path.join(out_dir, "**", "*.wav"), recursive=True)]
    pick = [f for f in files if stem in os.path.basename(f).lower() and "instrumental" not in os.path.basename(f).lower()]
    if not pick:
        raise RuntimeError("분리 결과에서 '%s' 파일을 찾지 못했어요. 만들어진 파일: %s" % (stem, [os.path.basename(f) for f in files]))
    return pick[0], work


JOBS = {}  # id -> {"work": 폴더, "stems": {이름: 경로}, "t": 시각}


def run_separation_all(in_wav):
    """in_wav를 6스템으로 분리해서 {스템 이름: 파일 경로}와 임시 폴더를 돌려줌"""
    work = tempfile.mkdtemp(prefix="tuneing_all_")
    in_dir = os.path.join(work, "in")
    out_dir = os.path.join(work, "out")
    os.makedirs(in_dir)
    os.makedirs(out_dir)
    src = os.path.join(in_dir, "song.wav")
    shutil.copy(in_wav, src)
    if MOCK:
        return {st: src for st in STEMS}, work
    cmd = [CLI, "--input_folder", in_dir, "--store_dir", out_dir, "--device", "cpu"]
    log("전체 분리 시작: " + " ".join(cmd))
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=3600)
    if p.returncode != 0:
        tail = (p.stderr or p.stdout or "")[-1500:]
        raise RuntimeError("bs-roformer-infer 실행 실패:\n" + tail)
    files = [f for f in glob.glob(os.path.join(out_dir, "**", "*.wav"), recursive=True)]
    stems = {}
    for st in STEMS:
        pick = [f for f in files if st in os.path.basename(f).lower() and "instrumental" not in os.path.basename(f).lower()]
        if pick:
            stems[st] = pick[0]
    if not stems:
        raise RuntimeError("분리 결과 파일을 찾지 못함: %s" % [os.path.basename(f) for f in files])
    return stems, work


def keep_job(stems, work):
    jid = "%d" % int(time.time() * 1000)
    JOBS[jid] = {"work": work, "stems": stems, "t": time.time()}
    for old in sorted(JOBS, key=lambda k: JOBS[k]["t"])[:-3]:  # 최근 3곡만 보관
        shutil.rmtree(JOBS[old]["work"], ignore_errors=True)
        JOBS.pop(old, None)
    return jid


def warmup():
    if MOCK:
        state.update(status="ready", message="준비 완료 (테스트 모드)")
        log("테스트 모드로 준비 완료")
        return
    if not CLI:
        state.update(status="error", message="bs-roformer-infer가 설치돼 있지 않아요. 터미널에서 python3 -m pip install bs-roformer-infer 를 먼저 실행해 주세요.")
        log(state["message"])
        return
    state.update(status="warming", message="모델 준비 중 (첫 실행이면 약 700MB 다운로드)")
    log(state["message"] + " ...")
    tmp = tempfile.mkdtemp(prefix="tuneing_warm_")
    try:
        w = os.path.join(tmp, "silence.wav")
        write_silence(w)
        with job_lock:
            out, work = run_separation(w, "guitar")
            shutil.rmtree(work, ignore_errors=True)
        state.update(status="ready", message="준비 완료")
        log("준비 완료! 이제 튠잉 곡 연습 페이지에서 '분리 후 따기'를 쓰면 돼요. (끄려면 Ctrl + C)")
    except Exception as e:
        state.update(status="error", message=str(e)[-600:])
        log("준비 실패: " + str(e))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


class Handler(BaseHTTPRequestHandler):
    server_version = "TuneingSep/1.0"

    def log_message(self, fmt, *args):
        pass

    def _cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS or origin.startswith("http://localhost") or origin.startswith("http://127.0.0.1"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Expose-Headers", "X-Seconds, X-Stem")

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/health":
            self._json(200, {"ok": state["status"] == "ready", "busy": job_lock.locked(), "all": True, **state})
        elif u.path == "/stem":
            q = parse_qs(u.query)
            job = JOBS.get((q.get("id", [""])[0]))
            name = (q.get("name", [""])[0] or "").lower()
            if not job or name not in job["stems"]:
                return self._json(404, {"error": "분리 결과가 없음 (도우미를 다시 켰다면 다시 분리)"})
            with open(job["stems"][name], "rb") as f:
                body = f.read()
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Stem", name)
            self.end_headers()
            self.wfile.write(body)
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == "/separate_all":
            return self._separate_all()
        if u.path != "/separate":
            return self._json(404, {"error": "not found"})
        if state["status"] != "ready":
            return self._json(503, {"error": state["message"]})
        stem = (parse_qs(u.query).get("stem", ["guitar"])[0] or "guitar").lower()
        if stem not in STEMS:
            return self._json(400, {"error": "stem은 %s 중 하나여야 해요" % ", ".join(STEMS)})
        n = int(self.headers.get("Content-Length", "0") or 0)
        if n <= 44 or n > MAX_BYTES:
            return self._json(413, {"error": "구간이 너무 길거나 비어 있어요 (최대 약 30초)"})
        data = self.rfile.read(n)
        if not job_lock.acquire(blocking=False):
            return self._json(429, {"error": "다른 분리 작업이 진행 중이에요. 잠시 뒤 다시 눌러 주세요."})
        tmp = tempfile.mkdtemp(prefix="tuneing_req_")
        work = None
        try:
            t0 = time.time()
            src = os.path.join(tmp, "clip.wav")
            with open(src, "wb") as f:
                f.write(data)
            log("구간 받음 (%.1f MB) → %s 분리" % (n / 1048576, stem))
            out, work = run_separation(src, stem)
            with open(out, "rb") as f:
                body = f.read()
            sec = time.time() - t0
            log("분리 완료 (%.0f초)" % sec)
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Seconds", "%.1f" % sec)
            self.send_header("X-Stem", stem)
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            log("분리 실패: " + str(e))
            self._json(500, {"error": str(e)[-800:]})
        finally:
            job_lock.release()
            shutil.rmtree(tmp, ignore_errors=True)
            if work:
                shutil.rmtree(work, ignore_errors=True)


def _separate_all(self):
    if state["status"] != "ready":
        return self._json(503, {"error": state["message"]})
    n = int(self.headers.get("Content-Length", "0") or 0)
    if n <= 44 or n > MAX_ALL:
        return self._json(413, {"error": "파일이 비었거나 너무 큼 (최대 약 8분)"})
    data = self.rfile.read(n)
    if not job_lock.acquire(blocking=False):
        return self._json(429, {"error": "다른 분리 작업이 진행 중 · 잠시 뒤 다시 시도"})
    tmp = tempfile.mkdtemp(prefix="tuneing_req_")
    try:
        t0 = time.time()
        src = os.path.join(tmp, "song.wav")
        with open(src, "wb") as f:
            f.write(data)
        log("곡 받음 (%.1f MB) → 6스템 분리" % (n / 1048576))
        stems, work = run_separation_all(src)
        jid = keep_job(stems, work)
        sec = time.time() - t0
        log("6스템 분리 완료 (%.0f초)" % sec)
        self._json(200, {"id": jid, "stems": sorted(stems), "seconds": round(sec, 1)})
    except Exception as e:
        log("분리 실패: " + str(e))
        self._json(500, {"error": str(e)[-800:]})
    finally:
        job_lock.release()
        shutil.rmtree(tmp, ignore_errors=True)


Handler._separate_all = _separate_all


def main():
    log("튠잉 분리 도우미 시작 · http://127.0.0.1:%d (이 컴퓨터 안에서만 열림)" % PORT)
    threading.Thread(target=warmup, daemon=True).start()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        log("종료합니다.")


if __name__ == "__main__":
    main()
