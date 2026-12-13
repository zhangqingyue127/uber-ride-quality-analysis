from pathlib import Path
import os, threading, time, webbrowser
from urllib.request import urlopen

os.chdir(Path(__file__).resolve().parent)
url = "http://127.0.0.1:8766/"


def available():
    try:
        with urlopen(url, timeout=2) as response:
            return b"Ride Operations" in response.read(2048)
    except OSError:
        return False


def show():
    for i in range(60):
        if available():
            webbrowser.open(url)
            return
        time.sleep(0.5)


if __name__ == "__main__":
    if available():
        webbrowser.open(url)
    else:
        import uvicorn

        threading.Thread(target=show, daemon=True).start()
        uvicorn.run("server:app", host="127.0.0.1", port=8766)
