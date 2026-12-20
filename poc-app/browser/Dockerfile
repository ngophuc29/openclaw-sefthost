FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation socat && rm -rf /var/lib/apt/lists/* && useradd --create-home browser
COPY launch.sh /usr/local/bin/launch-browser
USER browser
ENTRYPOINT ["/bin/sh", "/usr/local/bin/launch-browser"]
