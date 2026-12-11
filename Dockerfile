# Reproducible check environment for the PostgreSQL 16 module.
#
#   docker build -t clawhunt-3135:local .
#   docker run --rm clawhunt-3135:local
#
# The image carries the same Terraform version the evidence was produced with
# (1.9.8) plus Node.js 22, so the three checks run exactly as they did locally:
# the contract tests, the full fmt/init/validate/plan pipeline, and the AC4
# negative reproduction.
FROM hashicorp/terraform:1.9.8 AS tf

FROM node:22-bookworm-slim

# The official Terraform image is a single static binary; copy it into PATH.
COPY --from=tf /bin/terraform /usr/local/bin/terraform

# node:22-bookworm-slim ships without a CA bundle, and terraform's Go HTTP
# client reads the system pool from /etc/ssl/certs; copy the Mozilla roots from
# the Terraform stage instead of downloading them again.
COPY --from=tf /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
ENV SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt
ENV TF_IN_AUTOMATION=1 \
    TF_INPUT=0 \
    CHECKPOINT_DISABLE=1 \
    TF_PLUGIN_CACHE_DIR=/var/tf-plugin-cache

# Shared provider cache: the three init runs in the pipeline reuse one download.
RUN mkdir -p /var/tf-plugin-cache && chmod 0777 /var/tf-plugin-cache

WORKDIR /workspace
COPY . /workspace

# Offline hosts: mount a filesystem mirror and point TF_CLI_CONFIG_FILE at it,
#   docker run --rm -v /path/to/mirror:/mirror -e TF_CLI_CONFIG_FILE=/mirror/mirror.tfrc clawhunt-3135:local
ENTRYPOINT ["/bin/bash", "scripts/docker-verify.sh"]
