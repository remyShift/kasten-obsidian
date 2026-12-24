# Obsidian for Linux on a screen nobody sees, for `pnpm e2e` (docs/adr/0014). The image stays on the machine that builds
# it: Obsidian's licence lets no one hand the app on.
FROM node:26-bookworm-slim

# What Obsidian needs of a desktop: a screen, a window manager, the libraries of Electron, and typefaces that have the
# signs Kasten draws. Git is for `activity.spec.ts`.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    xvfb herbstluftwm ca-certificates curl git fonts-dejavu-core fonts-inter \
    libasound2 libatk-bridge2.0-0 libcups2 libdrm2 libgbm1 libgtk-3-0 libnss3 libxkbcommon0 libxss1 libxtst6 \
  && rm -rf /var/lib/apt/lists/*

# The version `manifest.json` asks for at least, held by a test. Each checksum is the one GitHub gives for the file.
ARG OBSIDIAN_VERSION=1.15.1
ARG SHA256_AMD64=09074f0635ecf366307d808d0fec06c01a87a0bcc66da6d34126ceece0eb8519
ARG SHA256_ARM64=acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70
RUN set -eu; \
  case "$(dpkg --print-architecture)" in \
    amd64) file="obsidian-$OBSIDIAN_VERSION.tar.gz"; sha256="$SHA256_AMD64" ;; \
    arm64) file="obsidian-$OBSIDIAN_VERSION-arm64.tar.gz"; sha256="$SHA256_ARM64" ;; \
    *) echo "No Obsidian for this processor" >&2; exit 1 ;; \
  esac; \
  curl -fsSL -o /tmp/obsidian.tar.gz \
    "https://github.com/obsidianmd/obsidian-releases/releases/download/v$OBSIDIAN_VERSION/$file"; \
  echo "$sha256  /tmp/obsidian.tar.gz" | sha256sum -c -; \
  mkdir /opt/obsidian; \
  tar -xzf /tmp/obsidian.tar.gz -C /opt/obsidian --strip-components=1; \
  chmod -R a+rX /opt/obsidian; \
  rm /tmp/obsidian.tar.gz

COPY obsidian.sh run-specs.sh /usr/local/bin/
ENV OBSIDIAN_PATH=/usr/local/bin/obsidian.sh

# Not root: the specs take the right to read a file away, which root ignores.
USER node
WORKDIR /work
ENTRYPOINT ["run-specs.sh"]
