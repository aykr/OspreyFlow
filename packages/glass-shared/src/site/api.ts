
export interface SiteControlPoint {
  px: number;
  py: number;
  lon: number;
  lat: number;
}

export interface Site {
  id: string;
  investigation_id: string;
  owning_unit: string;
  created_at: string;
  created_by: string;
  label: string;
  image_object_key: string;
  image_width_px: number;
  image_height_px: number;
  control_points:
    | readonly [
        SiteControlPoint,
        SiteControlPoint,
        SiteControlPoint,
        SiteControlPoint,
      ]
    | null;
  grid_rows: number | null;
  grid_cols: number | null;
  /** ADR-010 Amendment 2. `null` for a site stored before the marking. */
  marking: string | null;
}


