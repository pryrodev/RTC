"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { countryOptions } from "@/lib/countries";

const countryItems = countryOptions.map(({ code, label }) => ({ value: code, label: `${label} (${code})` }));

export function CountrySelect({ id, value, onValueChange, label = "Issuing country" }: { id: string; value: string; onValueChange: (value: string) => void; label?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select items={countryItems} onValueChange={(nextValue) => onValueChange(nextValue ?? "")} required value={value}>
        <SelectTrigger aria-label="Issuing country" className="w-full" id={id}>
          <SelectValue placeholder="Choose a country" />
        </SelectTrigger>
        <SelectContent>
          {countryOptions.map(({ code, label }) => (
            <SelectItem key={code} value={code}>{label} ({code})</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
