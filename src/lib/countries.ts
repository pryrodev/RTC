export type CountryOption = { code: string; label: string };

function buildCountryOptions(): CountryOption[] {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const options: CountryOption[] = [];
  for (let first = 65; first <= 90; first++) {
    for (let second = 65; second <= 90; second++) {
      const code = String.fromCharCode(first, second);
      const label = names.of(code);
      if (label && label !== code && !label.toLowerCase().includes("unknown region")) {
        options.push({ code, label });
      }
    }
  }
  return options.sort((a, b) => a.label.localeCompare(b.label));
}

export const countryOptions = buildCountryOptions();
