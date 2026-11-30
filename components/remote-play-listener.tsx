"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { playViaDaemon, toastDaemonPlayResult } from "@/lib/daemon";

export function RemotePlayListener() {
    useEffect(() => {
        const es = new EventSource("/api/remote-control");

        es.onmessage = async (event) => {
            try {
                const payload = JSON.parse(event.data);
                toast.info(`Request received for playback in ${payload.player.toUpperCase()}`);

                // Directly post to Aemond on your local machine
                const result = await playViaDaemon(payload);
                toastDaemonPlayResult(payload.player, result);
            } catch (err) {
                console.error("Remote play error:", err);
            }
        };

        return () => es.close();
    }, []);

    return null;
}