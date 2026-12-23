/** Shown at checkout when a reload lost the password a guest typed while booking. */
export function ReenterPasswordBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    return (
        <div className="p-8 rounded-3xl bg-[#9F2D5C]/5 border border-[#9F2D5C]/10 space-y-3">
            <label htmlFor="reenter-password" className="block font-bold text-slate-900 dark:text-white">
                Re-enter your password
            </label>
            <p id="reenter-password-help" className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Your password was not saved when the page reloaded. Type it again to create your account (at least 6
                characters), or leave this blank to book as a guest.
            </p>
            <input
                id="reenter-password"
                type="password"
                autoComplete="new-password"
                aria-describedby="reenter-password-help"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border-none rounded-2xl p-4 focus:ring-2 focus:ring-[#9F2D5C] outline-none"
            />
        </div>
    );
}
