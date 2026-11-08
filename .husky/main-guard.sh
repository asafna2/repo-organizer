# ER-6, D33, D55: no direct commits on main. Sourced by pre-commit and pre-merge-commit; the
# free GitHub plan has no branch protection for private repositories, so these hooks and
# pre-push are the guard.

# The branch a commit lands on. A rebase detaches HEAD, so during one the branch being rebased
# comes from the rebase state (a rebase of main counts as main).
current_branch() {
  branch="$(git symbolic-ref --short -q HEAD || true)"
  if [ -n "$branch" ]; then
    echo "$branch"
    return
  fi
  for state in rebase-merge rebase-apply; do
    head_name="$(git rev-parse --git-path "$state/head-name")"
    if [ -f "$head_name" ]; then
      sed 's|^refs/heads/||' "$head_name"
      return
    fi
  done
}

# refuse_on_main <hook> <what is blocked>
refuse_on_main() {
  if [ "$(current_branch)" = "main" ]; then
    echo "$1: $2 on main are blocked (ER-6). Create a branch first:" >&2
    echo "  git switch -c <type>/<short-name>" >&2
    exit 1
  fi
}
