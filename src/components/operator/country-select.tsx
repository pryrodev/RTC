"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { countryOptions } from "@/lib/countries";

const countryItems = countryOptions.map(({ code, label }) => ({ value: code, label: `${label} (${code})` }));

export function CountrySelect({ id, value, onValueChange }: { id: string; value: string; onValueChange: (value: string) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>Issuing country</Label>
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
      <p className="text-xs text-muted-foreground">Country name is shown; its two-letter code is saved.</p>
    </div>
  );
}
