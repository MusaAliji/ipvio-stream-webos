FROM node:24-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends git curl ca-certificates \
  && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
  && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list \
  && apt-get update && apt-get install -y --no-install-recommends gh \
  && rm -rf /var/lib/apt/lists/*

# Claude Code runs as the unprivileged "node" user (it refuses --dangerously-skip-permissions as root).
RUN npm install -g @anthropic-ai/claude-code

USER node
WORKDIR /home/node/workspace
RUN git config --global user.name "sandcastle-agent" \
  && git config --global user.email "sandcastle-agent@users.noreply.github.com"
