#!/bin/sh
# Chromium's own sandbox asks for rights that Docker does not give: here the container is the sandbox.
exec /opt/obsidian/obsidian --no-sandbox "$@"
