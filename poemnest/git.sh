#!/bin/bash
# Git for the POETIO site (frontend /var/www/html + backend /var/www/poemnest).
# The repository lives outside the web folders (/home/ubuntu/git/poetio.git) so it can never be downloaded.
#   /var/www/poemnest/git.sh status | diff | log --oneline | add -A html poemnest | commit -m "…"
exec git --git-dir=/home/ubuntu/git/poetio.git --work-tree=/var/www "$@"
