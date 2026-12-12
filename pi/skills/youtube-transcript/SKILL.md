---
name: youtube-transcript
description: "Busca título e transcrição (legendas) de um vídeo do YouTube como JSON, via yt-dlp. Use quando o usuário mandar um link do YouTube e você precisar do conteúdo falado para resumir, citar, analisar ou procurar dentro dele."
argument-hint: "<url_do_youtube>"
---

# youtube-transcript

Port de `amosblomqvist/pi-config` (MIT). Baixa as legendas pelo `yt-dlp` e devolve `{title, transcript}` em JSON.

## Pré-requisito

```bash
command -v yt-dlp || sudo dnf install yt-dlp   # o guard bloqueia sudo: rode você mesmo
python3 --version                               # só stdlib, sem venv
```

## Uso

O script mora na pasta desta skill:

```bash
python3 <pasta-desta-skill>/fetch_transcript.py "<url_do_youtube>"
```

## Saída

JSON no stdout (logs vão para stderr):

```json
{ "title": "Título do vídeo", "transcript": "texto corrido, sem timestamps" }
```

## Idiomas

Ordem de preferência: manual **pt** (`pt`, `pt-BR`, `pt-PT`) → manual `en` → qualquer manual → automática `pt` → automática `en` → qualquer automática. Sem legenda nenhuma, o script sai com código ≠ 0 e uma mensagem no stderr.

## Notas

- A transcrição é texto puro, sem marcação de tempo — bom para resumir e citar, ruim para "onde fala X aos 12min".
- Vídeo com legenda desativada ou só com legendas não-pt/en pode cair em qualquer automática; se falhar, o caminho alternativo é `fetch_content` na URL do vídeo (a `pi-web-access` transcreve/analisa vídeo).
- Vídeo longo gera JSON grande: se só interessar um trecho, processe com `bash` (`python3 -c`/`jq`/`grep`) em vez de despejar tudo no contexto.
