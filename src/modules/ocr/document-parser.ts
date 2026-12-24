export type OcrDocumentType = "NATIONAL_ID" | "PASSPORT";
export type OcrDocumentFields = { fullName?: string; documentNumber?: string; dateOfBirth?: string; placeOfIssue?: string; sex?: "M" | "F" | "X"; nationality?: string; issuingState?: string; issuingAuthority?: string; issuingCountry?: string };

class DocumentOcrError extends Error {
  code = "OCR_INVALID_RESPONSE";
}
export function extractDocumentFields(value: unknown, documentType: OcrDocumentType): OcrDocumentFields {
  if (!Array.isArray(value)) throw new DocumentOcrError("Document OCR returned an invalid response.");
  const variants = value.filter(Array.isArray) as unknown[][];
  if (variants.length) {
    const extracted = variants.map((lines) => extractDocumentFields(lines, documentType));
    const fields: OcrDocumentFields = {};
    for (const key of ["fullName", "documentNumber", "dateOfBirth", "placeOfIssue", "sex", "nationality", "issuingState", "issuingAuthority", "issuingCountry"] as const) {
      const candidate = extracted.map((item) => item[key]).find((item) => typeof item === "string" && item.length > 0);
      if (candidate) Object.assign(fields, { [key]: candidate });
    }
    return fields;
  }
  const records = value.flatMap((line): Array<{ text: string; box?: [number, number, number, number] }> => {
    if (typeof line === "string") {
      const text = line.trim().replace(/\s+/g, " ");
      return text ? [{ text }] : [];
    }
    if (!line || typeof line !== "object" || !("text" in line) || typeof line.text !== "string") return [];
    const text = line.text.trim().replace(/\s+/g, " ");
    if (!text) return [];
    const rawBox = "box" in line && Array.isArray(line.box) ? line.box : undefined;
    const box = rawBox?.length >= 4 && rawBox.slice(0, 4).every((coordinate: unknown) => typeof coordinate === "number" && Number.isFinite(coordinate))
      ? rawBox.slice(0, 4) as [number, number, number, number]
      : undefined;
    return [{ text, ...(box ? { box } : {}) }];
  }).slice(0, 150);
  const lines = records.map((record) => record.text);
  const fieldLabels = [
    /\b(?:amazina|names?|full\s+name|given\s+names|surname|name\s+of\s+holder|holder\s+name)\b/i,
    /\b(?:indangamuntu|national\s+id(?!entity)(?:\s*(?:no\.?|number))?|national\s+identity\s*(?:no\.?|number)|identity\s*(?:no\.?|number)|document\s*(?:no\.?|number)|id\s*(?:no\.?|number))\b/i,
    /\b(?:itariki\s+yavutse(?:ho?)?|date\s+of\s+birth|birth\s+date)\b/i,
    /\b(?:igitsina|sex)\b/i,
    /\b(?:aho\s+yatangiwe|place\s+of\s+issue|issued\s+at)\b/i,
    /\b(?:nationality|issuing\s+state|issuing\s+authority|authority)\b/i,
  ];
  const compactFieldLabels = ["amazina", "names", "fullname", "given names", "surname", "national id", "national identity", "indangamuntu", "document number", "id number", "date of birth", "igitsina", "sex", "place of issue", "issued at", "nationality", "issuing state", "issuing authority", "authority"]
    .map((label) => label.replace(/[^a-z0-9]/gi, "").toLowerCase());
  const editDistance = (left: string, right: string) => {
    const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let row = 1; row <= left.length; row += 1) {
      let diagonal = previous[0]!;
      previous[0] = row;
      for (let column = 1; column <= right.length; column += 1) {
        const above = previous[column]!;
        previous[column] = Math.min(previous[column]! + 1, previous[column - 1]! + 1, diagonal + (left[row - 1] === right[column - 1] ? 0 : 1));
        diagonal = above;
      }
    }
    return previous[right.length]!;
  };
  const isFieldLabel = (text: string) => {
    // A document can print a second-language label beside the first one, so
    // OCR may return both labels as one line rather than a label and a value.
    if (fieldLabels.some((pattern) => pattern.test(text))) return true;
    const normalized = text.replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (normalized.length < 6 || normalized.length > 32) return false;
    return compactFieldLabels.some((label) => editDistance(normalized, label) <= Math.max(2, Math.floor(label.length * 0.35)));
  };
  const readLabeled = (labels: RegExp) => {
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index]!;
      const match = line.match(labels);
      if (!match) continue;
      const matches = [...line.matchAll(new RegExp(labels.source, labels.flags.includes("g") ? labels.flags : `${labels.flags}g`))];
      const lastMatch = matches.at(-1) ?? match;
      const inline = line.slice(lastMatch.index! + lastMatch[0].length).replace(/^\s*[\/:#.-]?\s*/, "").trim();
      if (inline && !isFieldLabel(inline)) return inline.length <= 160 ? inline : undefined;
      const labelBox = records[index]?.box;
      if (labelBox) {
        const [boxLeft, top, boxRight, bottom] = labelBox;
        const boxWidth = boxRight - boxLeft;
        const textLength = Math.max(1, line.length);
        const labelLeft = boxLeft + boxWidth * (lastMatch.index! / textLength);
        const labelRight = boxLeft + boxWidth * ((lastMatch.index! + lastMatch[0].length) / textLength);
        const left = Math.max(boxLeft, labelLeft);
        const right = Math.min(boxRight, Math.max(labelLeft, labelRight));
        const centerX = (left + right) / 2;
        const centerY = (top + bottom) / 2;
        const labelHeight = bottom - top;
        const candidates = records.flatMap((record, candidateIndex) => {
          if (candidateIndex === index || !record.box || isFieldLabel(record.text)) return [];
          const [candidateLeft, candidateTop, candidateRight, candidateBottom] = record.box;
          const candidateCenterX = (candidateLeft + candidateRight) / 2;
          const candidateCenterY = (candidateTop + candidateBottom) / 2;
          const verticalDistance = candidateCenterY - centerY;
          if (verticalDistance < labelHeight * 0.35) return [];
          const horizontalGap = Math.max(0, left - candidateRight, candidateLeft - right);
          const candidateHeight = candidateBottom - candidateTop;
          const sameColumn = horizontalGap <= Math.max(24, labelHeight * 1.5)
            || Math.abs(candidateCenterX - centerX) <= Math.max(48, (right - left) * 0.7);
          if (!sameColumn || verticalDistance > Math.max(120, labelHeight * 5, candidateHeight * 5)) return [];
          return [{ text: record.text, score: verticalDistance + horizontalGap * 0.35 }];
        }).sort((a, b) => a.score - b.score);
        const nearbyCandidate = candidates[0]?.text;
        if (nearbyCandidate && nearbyCandidate.length <= 160) return nearbyCandidate;
      }
      const candidate = lines[index + 1] || "";
      if (candidate && candidate.length <= 160 && !isFieldLabel(candidate)) return candidate;
    }
    return undefined;
  };
  let fullName = readLabeled(/\b(?:amazina|names?|full\s+name|given\s+names|surname|name\s+of\s+holder|holder\s+name)\b/i);
  if (documentType === "NATIONAL_ID" && fullName) {
    const [surname, ...givenNames] = fullName.split(",");
    const normalizeNameLetters = (part: string) => part
      .replace(/^n[o0]\s+c\s+(?=[A-Z]{4,}\b)/u, "")
      .replace(/^\s*[=|:;,.~·-]+\s*/u, "")
      .replace(/^[a-z]\s+(?=[A-ZÀ-Þ])/u, "")
      .replace(/0/g, "O")
      .replace(/\s+/g, " ")
      .trim();
    fullName = givenNames.length
      ? `${normalizeNameLetters(surname!).toLocaleUpperCase("en-US")}, ${normalizeNameLetters(givenNames.join(","))}`
      : normalizeNameLetters(fullName);
  }
  const documentNumberLabel = documentType === "PASSPORT"
    ? /\b(?:passport\s*(?:no|number)?|document\s*(?:no|number))\b/i
    : /\b(?:indangamuntu|national\s+id(?!entity)(?:\s*(?:no\.?|number))?|national\s+identity\s*(?:no\.?|number)|identity\s*(?:no\.?|number)|document\s*(?:no\.?|number)|id\s*(?:no\.?|number))\b/i;
  let documentNumber = readLabeled(documentNumberLabel);
  if (documentType === "NATIONAL_ID") {
    const labelIndex = lines.findIndex((line) => documentNumberLabel.test(line));
    const candidateLines = labelIndex < 0 ? [] : lines.slice(labelIndex, labelIndex + 3).map((line, offset) => {
      if (offset === 0) {
        const matches = [...line.matchAll(new RegExp(documentNumberLabel.source, "ig"))];
        const lastMatch = matches.at(-1);
        return lastMatch ? line.slice(lastMatch.index! + lastMatch[0].length).replace(/^\s*[\/:#.-]?\s*/, "") : "";
      }
      return /^[\d\s./-]+$/.test(line) ? line : "";
    });
    const numericCandidate = candidateLines
      .map((candidate) => candidate.replace(/\D/g, ""))
      .find((candidate) => candidate.length >= 10 && candidate.length <= 32);
    const visibleNumericCandidate = lines
      .map((line) => line.replace(/\D/g, ""))
      .filter((candidate) => candidate.length >= 10 && candidate.length <= 32)
      .sort((a, b) => b.length - a.length)[0];
    if (numericCandidate) documentNumber = numericCandidate;
    else if (visibleNumericCandidate) documentNumber = visibleNumericCandidate;
  }
  const birthDateLabel = /\b(?:itariki\s+yavutse(?:ho?)?|date\s+of\s+birth|birth\s+date)\b/i;
  const rawDateOfBirth = readLabeled(birthDateLabel);
  const datePattern = /(?:^|\D)(\d{4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})(?:\D|$)|(?:^|\D)(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})(?:\D|$)/;
  const dateText = rawDateOfBirth?.match(datePattern)?.[0];
  const dateMatch = dateText?.match(datePattern);
  let dateOfBirth: string | undefined;
  if (dateMatch) {
    const year = Number(dateMatch[1] ?? dateMatch[6]);
    const month = Number(dateMatch[2] ?? dateMatch[5]);
    const day = Number(dateMatch[3] ?? dateMatch[4]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      dateOfBirth = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  } else if (documentType === "NATIONAL_ID" && lines.some((line) => birthDateLabel.test(line))) {
    // The focused OCR crop can recover the date digits but omit their slash
    // separators. Require the birth-date label in this same crop before parsing.
    const compactCandidates = [...new Set(lines.flatMap((line) => line.match(/\d[\d\s./-]{4,14}\d/g)?.map((candidate) => candidate.replace(/\D/g, "")).filter((candidate) => candidate.length >= 6 && candidate.length <= 8) ?? []))];
    const parsedDates = new Set<string>();
    for (const digits of compactCandidates) {
      const prefix = digits.slice(0, -4);
      const year = Number(digits.slice(-4));
      for (const dayLength of [1, 2]) {
        const monthLength = prefix.length - dayLength;
        if (monthLength < 1 || monthLength > 2) continue;
        const day = Number(prefix.slice(0, dayLength));
        const month = Number(prefix.slice(dayLength));
        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
          parsedDates.add(`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      }
    }
    if (parsedDates.size === 1) [dateOfBirth] = parsedDates;
  }
  const rawSex = readLabeled(/\b(?:igitsina|sex)\b/i)?.toUpperCase() ?? "";
  let sex: OcrDocumentFields["sex"] = /\b(?:M|MALE|GABO)\b/.test(rawSex) ? "M" : /\b(?:F|FEMALE|GORE)\b/.test(rawSex) ? "F" : /\bX\b/.test(rawSex) ? "X" : undefined;
  if (!sex && documentType === "NATIONAL_ID") {
    if (lines.some((line) => line.trim().length <= 16 && /\bgabo/i.test(line))) sex = "M";
    else if (lines.some((line) => line.trim().length <= 16 && /\bgore/i.test(line))) sex = "F";
  }
  const rawPlaceOfIssue = readLabeled(/\b(?:aho\s+yatangiwe|place\s+of\s+issue|issued\s+at)\b/i);
  const placeOfIssue = rawPlaceOfIssue
    ?.replace(/^.*?\b(?:gabo|gore)\s*[/|,-]?\s*[mfx]\b[\s~|:;=,-]*/i, "")
    .replace(/^[\s~|:;=,-]+/u, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  let nationality: string | undefined;
  let issuingState: string | undefined;
  const issuingAuthority = documentType === "PASSPORT"
    ? readLabeled(/\b(?:issuing\s+authority|authority|authorit(?:y|é))\b/i)?.replace(/\s+/g, " ").slice(0, 120)
    : undefined;
  if (documentType === "PASSPORT") {
    const normalized = lines.map((line) => line.replace(/\s/g, ""));
    const mrzFirstLine = normalized.find((line) => /^P<[A-Z]{3}/.test(line));
    const mrzName = normalized.find((line) => /^P<[A-Z]{3}[A-Z<]+<<[A-Z<]+/.test(line));
    if (mrzName) {
      const [surnamePart, givenPart] = mrzName.slice(5).split("<<");
      const surname = (surnamePart ?? "").replaceAll("<", " ").trim();
      const given = (givenPart ?? "").replaceAll("<", " ").trim();
      if (!fullName && surname && given) fullName = `${given} ${surname}`.replace(/\s+/g, " ");
    }
    const mrzDocumentLine = normalized.find((line) => /^[A-Z0-9<]{9}[0-9][A-Z<]{3}[0-9]{6}[0-9][MF<]/.test(line));
    if (!documentNumber && mrzDocumentLine) documentNumber = mrzDocumentLine.slice(0, 9).replaceAll("<", "").trim() || undefined;
    const mrzIssuingState = mrzFirstLine?.slice(2, 5);
    if (mrzIssuingState && /^[A-Z]{3}$/.test(mrzIssuingState)) issuingState = mrzIssuingState;
    const mrzNationality = mrzDocumentLine?.slice(10, 13);
    if (mrzNationality && /^[A-Z]{3}$/.test(mrzNationality)) nationality = mrzNationality;
    if (!sex && mrzDocumentLine) {
      const mrzSex = mrzDocumentLine[20];
      if (mrzSex === "M" || mrzSex === "F") {
        sex = mrzSex;
      }
    }
  }
  const issuingCountry = documentType === "NATIONAL_ID" && lines.some((line) =>
    /\b(?:republic\s+of\s+rwanda|repub(?:u)?lika\s+y(?:['’]?u)?\s+rwanda|rwanda\s+national\s+id)\b/i.test(line),
  ) ? "RW" : undefined;
  return {
    ...(fullName ? { fullName: fullName.replace(/\s+/g, " ").slice(0, 160) } : {}),
    ...(documentNumber ? { documentNumber: documentNumber.toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 64) } : {}),
    ...(dateOfBirth ? { dateOfBirth } : {}),
    ...(placeOfIssue ? { placeOfIssue } : {}),
    ...(sex ? { sex } : {}),
    ...(nationality ? { nationality } : {}),
    ...(issuingState ? { issuingState } : {}),
    ...(issuingAuthority ? { issuingAuthority } : {}),
    ...(issuingCountry ? { issuingCountry } : {}),
  };
}
