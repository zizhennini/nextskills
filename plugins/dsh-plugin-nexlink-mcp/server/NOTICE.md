# Third-party notice

`server/mcp_server.py`, `server/requirements.txt`, and `server/README.md` are
copied from [zizhennini/nexlink](https://github.com/zizhennini/nexlink),
directory `mcp/`, commit `f958d0fbc24f1019989b3cb3d26a4a86cd7e8e23`.
That project is licensed under the Apache License 2.0.

Local modifications (both marked in the file header):

1. `CONFIG_FILE` honours `NEXLINK_CONFIG`, so the persisted device file lives in
   a writable data directory instead of beside the installed package.
2. Startup treats `NEXLINK_IP` as an initial device address when no config file
   exists yet.

No tool behaviour, endpoint, or payload format was changed.
