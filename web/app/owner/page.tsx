"use client";

import React from "react";
import StitchOverview from "@/src/components/owner/stitch/StitchOverview";
import DashboardShell from "@/src/components/owner/stitch/DashboardShell";
import { Loader2 } from "lucide-react";
import { useIsMounted } from "@/src/hooks/useIsMounted";

export default function OwnerPage() {
    const mounted = useIsMounted();

    if (!mounted) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">
                <Loader2 size={48} className="animate-spin text-[#9F2D5C]" />
            </div>
        );
    }

    return (
        <DashboardShell>
            <StitchOverview />
        </DashboardShell>
    );
}
