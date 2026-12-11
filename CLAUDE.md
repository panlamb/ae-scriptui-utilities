# ae-scriptui-utilities · rules for Claude

This is the public repo for Panos's After Effects scripts. It is not the place where the process is written down.

**Before any script work here (a new script, a fix, a new version, a test, Drive upload, a release), read
`tools/REGISTRY.md` in `panlamb/video-tests` in full and follow its `/new-script` skill
(`.claude/skills/new-script/SKILL.md` there).** Add `panlamb/video-tests` to the session if it is not attached.
The registry is the single source: where files live, Drive folder ids, versions, what is tested or public, the
12-section English guide, the ES3 technical checklist and the release steps. Do not ask Panos what it answers.

Every change to a script in this repo also means, in the same session:
1. Copy the `.jsx` and its `<Name>_GUIDE.txt` to `tools/ae-panels/` in `panlamb/video-tests`.
2. Update `tools/REGISTRY.md` there (table row + "Per-script history") in the same commit.
3. Drive: upload `.jsx` + guide to the script's own subfolder in "Ae plugins"; old files to the Drive trash.
4. Version in the header comment, the window title and the guide's VERSION HISTORY.
5. Checks: `node tools/release/es3words.cjs <file>` and an acorn ES3 parse (both in video-tests; `npm i acorn` in a
   scratch folder and set `NODE_PATH` if it is missing).

Untested versions never go public (portfolio). Replies to Panos: Greek, short.
