import { Suspense } from "react"

import { ReportWorkbook } from "../../_components/report-workbook"

export default function SharedReportPage() {
  // id звіту читається з URL на клієнті — всередині Suspense.
  return (
    <Suspense fallback={null}>
      <ReportWorkbook section="shared" />
    </Suspense>
  )
}
