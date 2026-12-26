FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip \
 && curl -fsSL https://deno.land/install.sh | DENO_INSTALL=/usr/local sh \
 && apt-get purge -y unzip && apt-get autoremove -y && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir -U "yt-dlp[default]" bgutil-ytdlp-pot-provider
WORKDIR /app
COPY server.py .
ENV PORT=8787 PYTHONUNBUFFERED=1
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD curl -fs http://127.0.0.1:8787/health || exit 1
CMD ["python3", "server.py"]
