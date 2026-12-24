import Link from "next/link";

interface AccountProblemBoxProps {
    message: string;
    onContinueAsGuest: () => void;
}

/** Shown by the Pay button when a guest asked for an account and none was made. Payment has not started. */
export function AccountProblemBox({ message, onContinueAsGuest }: AccountProblemBoxProps) {
    return (
        <div role="alert" className="p-6 rounded-3xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 space-y-4">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200 leading-relaxed">
                {message} Nothing has been charged.
            </p>
            <div className="flex flex-wrap gap-3">
                <Link
                    href="/login?redirect=/checkout"
                    className="px-6 py-3 rounded-full text-sm font-bold text-white bg-[#9F2D5C] hover:bg-[#B8326A] transition-colors"
                >
                    Log in
                </Link>
                <button
                    type="button"
                    onClick={onContinueAsGuest}
                    className="px-6 py-3 rounded-full text-sm font-bold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:border-[#9F2D5C] transition-colors"
                >
                    Continue as a guest
                </button>
            </div>
        </div>
    );
}
