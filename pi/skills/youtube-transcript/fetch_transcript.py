#!/usr/bin/env python3
"""Busca título e transcrição de um vídeo do YouTube via yt-dlp.

Port de amosblomqvist/pi-config (skills/youtube-transcript, MIT), com duas
mudanças: prefere legenda em português antes de inglês, e aceita legenda manual
em qualquer idioma antes de cair na automática.

Preferência: manual pt → manual en → manual qualquer → automática pt → automática
en → automática qualquer. O yt-dlp baixa o json3, então não dependemos de SSL do
urllib.
"""
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile

PREFERIDOS = ["pt", "pt-BR", "pt-PT", "en", "en-US", "en-GB"]


def get_metadata(url):
    cmd = ["yt-dlp", "--dump-json", "--no-warnings", "--skip-download", url]
    try:
        return json.loads(subprocess.run(cmd, capture_output=True, text=True, check=True).stdout)
    except subprocess.CalledProcessError as e:
        print(f"yt-dlp falhou: {e.stderr}", file=sys.stderr)
        sys.exit(1)
    except FileNotFoundError:
        print("yt-dlp não encontrado no PATH. Instale com: sudo dnf install yt-dlp", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"erro inesperado: {e}", file=sys.stderr)
        sys.exit(1)


def pick_lang(info):
    """Retorna (lang, is_auto) da melhor faixa de legenda, ou None."""
    subs = info.get("subtitles") or {}
    auto = info.get("automatic_captions") or {}

    def primeiro(tabela, prefixos):
        for lang in PREFERIDOS:
            if lang in tabela:
                return lang
        for lang in tabela:
            if lang.startswith(prefixos):
                return lang
        return None

    for tabela, is_auto in ((subs, False), (auto, True)):
        lang = primeiro(tabela, ("pt",))
        if lang:
            return lang, is_auto
        lang = primeiro(tabela, ("en",))
        if lang:
            return lang, is_auto
    return None


def download_subtitle(url, lang, is_auto, outdir):
    cmd = [
        "yt-dlp",
        "--skip-download",
        "--no-warnings",
        "--sub-format", "json3",
        "--sub-langs", lang,
        "--write-auto-subs" if is_auto else "--write-subs",
        "-o", os.path.join(outdir, "%(id)s.%(ext)s"),
        url,
    ]
    try:
        subprocess.run(cmd, capture_output=True, text=True, check=True)
    except subprocess.CalledProcessError as e:
        print(f"falha ao baixar legendas: {e.stderr}", file=sys.stderr)
        sys.exit(1)

    matches = glob.glob(os.path.join(outdir, "*.json3"))
    if not matches:
        print("o yt-dlp não gerou arquivo json3.", file=sys.stderr)
        sys.exit(1)
    return matches[0]


def extract_text(path):
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    partes = []
    for event in data.get("events", []):
        for seg in event.get("segs", []) or []:
            texto = seg.get("utf8", "")
            if texto.strip() and texto != "\n":
                partes.append(texto.strip())
    return " ".join(partes)


def main():
    if len(sys.argv) < 2:
        print("uso: fetch_transcript.py <url_do_youtube>", file=sys.stderr)
        sys.exit(1)

    url = sys.argv[1]

    print("buscando metadados...", file=sys.stderr)
    info = get_metadata(url)
    title = info.get("title", "sem_titulo")

    pick = pick_lang(info)
    if pick is None:
        print(f"sem legendas para: {title}", file=sys.stderr)
        sys.exit(1)
    lang, is_auto = pick

    tmpdir = tempfile.mkdtemp(prefix="yt-transcript-")
    try:
        print(f"baixando legendas {'automáticas ' if is_auto else ''}({lang})...", file=sys.stderr)
        transcript = extract_text(download_subtitle(url, lang, is_auto, tmpdir))
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)

    print(json.dumps({"title": title, "transcript": transcript}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
