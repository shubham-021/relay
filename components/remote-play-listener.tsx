"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { DEFAULT_PLAYER_PROTOCOL } from "@/lib/constants";
import { playViaDaemon, toastDaemonPlayResult } from "@/lib/daemon";

export function RemotePlayListener() {
    useEffect(() => {
        const es = new EventSource("/api/remote-control");

        es.onmessage = async (event) => {
            try {
                const payload = JSON.parse(event.data);
                const player = typeof payload?.player === "string" ? payload.player : DEFAULT_PLAYER_PROTOCOL;
                toast.info(`Request received for playback in ${player.toUpperCase()}`);

                // Directly post to Aemond on your local machine
                const result = await playViaDaemon({ ...payload, player });
                toastDaemonPlayResult(player, result);
            } catch (err) {
                console.error("Remote play error:", err);
            }
        };

        return () => es.close();
    }, []);

    return null;
}