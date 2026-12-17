import { Check, Circle } from 'lucide-react'
import { validatePassword } from '../../lib/password'

interface PasswordCriteriaProps {
  password: string
}

export function PasswordCriteria({ password }: PasswordCriteriaProps) {
  const checks = validatePassword(password)

  const items = [
    { key: 'minLength', label: 'Minimum 8 characters', passed: checks.minLength },
    { key: 'hasUppercase', label: 'At least 1 uppercase letter (A-Z)', passed: checks.hasUppercase },
    { key: 'hasNumber', label: 'At least 1 number (0-9)', passed: checks.hasNumber },
    { key: 'hasSpecial', label: 'At least 1 special character (!@#$...)', passed: checks.hasSpecial },
  ]

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/80 p-3.5">
      <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
        Password Requirements
      </p>
      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.key}
            className={`flex items-center gap-2.5 text-xs font-medium transition-colors ${
              item.passed ? 'text-emerald-700' : 'text-gray-500'
            }`}
          >
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                item.passed
                  ? 'border-emerald-500 bg-emerald-500 text-white'
                  : 'border-gray-300 bg-white text-transparent'
              }`}
            >
              {item.passed ? (
                <Check className="h-3 w-3 stroke-[3]" />
              ) : (
                <Circle className="h-2.5 w-2.5" />
              )}
            </span>
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
