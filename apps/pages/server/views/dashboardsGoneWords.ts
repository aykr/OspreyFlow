/**
 * The page at the old `/reports/dashboards` address (izi 058, p40): dashboards are no longer part of OspreyFlow (ADR-156), so the address says
 * so, in the frame, with a way on to the case's Reports, in place of a bare "Page not found". Still a 404: nothing is served here.
 */
export const DASHBOARDS_GONE = {
  title: "Dashboards are no longer part of this service",
  message: "Figures, trends and published reports cover what a dashboard did.",
  reportsLink: "Go to this case's Reports",
  homeLink: "Go to Home",
} as const;
