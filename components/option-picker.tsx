"use client"

// A dropdown drawn like the rest of the sheet, used instead of the browser's
// own <select>. Built on Base UI's Select, which handles the keyboard,
// screen readers and keeping the list on screen.

import { Select } from "@base-ui/react/select"
import { Check, ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

export type OptionGroup = {
  label?: string // heading above the group, e.g. "Program electives"
  options: { value: string; label: string }[]
}

export function OptionPicker({
  value,
  onChange,
  groups,
  placeholder,
  ariaLabel,
  disabled = false,
  className,
}: {
  value: string | null
  onChange: (value: string) => void
  groups: OptionGroup[]
  placeholder: string // shown while nothing is picked
  ariaLabel: string
  disabled?: boolean
  className?: string
}) {
  const options = groups.flatMap((g) => g.options)

  return (
    <Select.Root
      items={options}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next)
      }}
      disabled={disabled}
    >
      <Select.Trigger
        aria-label={ariaLabel}
        className={cn(
          "flex min-h-11 w-full cursor-pointer items-center justify-between gap-1 border-2 border-input bg-background px-2 text-left text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring data-disabled:cursor-default data-disabled:opacity-50",
          className
        )}
      >
        <Select.Value placeholder={placeholder} />
        <Select.Icon>
          <ChevronDown aria-hidden="true" className="size-4 text-primary" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          alignItemWithTrigger={false}
          sideOffset={4}
          collisionPadding={8}
          className="z-50"
        >
          <Select.Popup className="max-h-[min(22rem,var(--available-height))] max-w-[var(--available-width)] min-w-[var(--anchor-width)] overflow-y-auto border-2 border-primary bg-popover text-popover-foreground shadow-lg">
            <Select.List>
              {groups.map((group, i) => (
                <Select.Group key={group.label ?? i}>
                  {group.label && (
                    <Select.GroupLabel className="print-label border-b border-border bg-muted px-3 py-2">
                      {group.label}
                    </Select.GroupLabel>
                  )}
                  {group.options.map((option) => (
                    <Select.Item
                      key={option.value}
                      value={option.value}
                      className="flex min-h-11 cursor-pointer items-center justify-between gap-3 border-b border-border px-3 py-2 text-sm outline-none data-highlighted:bg-secondary data-selected:font-bold"
                    >
                      <Select.ItemText>{option.label}</Select.ItemText>
                      <Select.ItemIndicator>
                        <Check
                          aria-hidden="true"
                          className="size-4 text-primary"
                        />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.Group>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}
