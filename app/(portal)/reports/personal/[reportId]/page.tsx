import { Suspense } from "react"

import { ReportWorkbook } from "../../_components/report-workbook"

export default function PersonalReportPage() {
  // id звіту читається з URL на клієнті — всередині Suspense.
  return (
    <Suspense fallback={null}>
      <ReportWorkbook section="personal" />
    </Suspense>
  )
}
