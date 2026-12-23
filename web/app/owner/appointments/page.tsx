"use client";

import React from "react";
import DashboardShell from "@/src/components/owner/stitch/DashboardShell";
import StitchAppointments from "@/src/components/owner/stitch/StitchAppointments";
import { Loader2 } from "lucide-react";
import { useIsMounted } from "@/src/hooks/useIsMounted";

export default function OwnerAppointmentsPage() {
    const mounted = useIsMounted();

    if (!mounted) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">
                <Loader2 size={48} className="animate-spin text-[#6b38d4]" />
            </div>
        );
    }

    return (
        <DashboardShell>
            <StitchAppointments />
        </DashboardShell>
    );
}
