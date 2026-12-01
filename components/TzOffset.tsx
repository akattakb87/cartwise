'use client';
// Sends the editor's timezone offset with the form so "ends at" times are read in their local time.
export default function TzOffset() {
  return <input type="hidden" name="tz_offset" value={typeof window === 'undefined' ? '0' : String(new Date().getTimezoneOffset())} suppressHydrationWarning readOnly />;
}
