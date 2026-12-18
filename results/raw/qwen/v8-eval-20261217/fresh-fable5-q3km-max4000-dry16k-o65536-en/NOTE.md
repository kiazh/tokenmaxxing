# Fresh run 5 attempt 1 - never reached the model

OpenCode logged immediate `ECONNREFUSED` retries. The dry-16k Fable server had exited cleanly after the
launcher shell finished (log ended at task 253, no crash trace). Relaunched the server in its own command,
verified `/health`, and repeated as `fresh-fable5-q3km-max4000-dry16k-o65536-r2-en`.
