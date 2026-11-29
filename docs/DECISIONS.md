# Decisions

- Phase 0 preflight was not run before the overnight start; its checks happen as each tool is first needed.
- No git remote and no `gh` CLI: commits stay local, nothing is pushed or published on the human's behalf.
- Vite 7 + plugin-react 5 because the machine and the image run Node 20.
- No router library: four screens and /test are handled with the History API.
- Keys still equal to the .env.example placeholders ("your-...") count as not set.
