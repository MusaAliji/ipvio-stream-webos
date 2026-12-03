FROM node:24-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends git curl ca-certificates \
  && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
  && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list \
  && apt-get update && apt-get install -y --no-install-recommends gh \
  && rm -rf /var/lib/apt/lists/*

# Claude Code runs unprivileged (it refuses --dangerously-skip-permissions as root).
RUN npm install -g @anthropic-ai/claude-code

# Sandcastle expects user "agent" with home /home/agent; `sandcastle docker build-image` passes the host UID/GID.
ARG AGENT_UID=1000
ARG AGENT_GID=1000
RUN groupmod -o -g $AGENT_GID node && usermod -o -u $AGENT_UID -g $AGENT_GID -d /home/agent -m -l agent node
USER ${AGENT_UID}:${AGENT_GID}
WORKDIR /home/agent
RUN git config --global user.name "sandcastle-agent" \
  && git config --global user.email "sandcastle-agent@users.noreply.github.com"

# Keep the container alive: Sandcastle starts it detached and runs every command via `docker exec`.
ENTRYPOINT ["sleep", "infinity"]
