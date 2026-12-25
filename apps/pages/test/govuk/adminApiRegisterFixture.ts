/**
 * A small fixture of the Conduit's `GET /v1/admin/api-reference` as it will answer once seat 1's API-2 has merged (0.7.7 item API-6): 15 routes
 * taken from the register's own words (`services/api/route_registry.py`'s `ROUTE_WORDS`, API-2), each carrying the agreed
 * fields (D-378): `area`, `group` (one of the four top areas), `summary`, `audience`, `used_by`, `reason`, `decision`. The rights are invented for the fixture (the data file holds
 * none), and the parameters and responses are the bare minimum. Empty `used_by` is a route no page uses (with its `reason`, or none).
 * Synthetic throughout: no data, only route words.
 */
export const REGISTER_DOCUMENT = {
  "openapi": "3.1.0",
  "info": {
    "title": "Synthetic service",
    "version": "0.7.7"
  },
  "paths": {
    "/healthz": {
      "get": {
        "summary": "Says whether the service is up, without needing a sign-in",
        "operationId": "get_healthz",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": null,
        "area": "Service (liveness, version, OpenAPI document)",
        "audience": "outside deployment orchestrator",
        "used_by": "",
        "reason": "Published contract: called by the deployment orchestrator that starts the service",
        "decision": "ADR-049",
        "group": "Everything else"
      }
    },
    "/v1/admin/api-reference": {
      "get": {
        "summary": "Gives the full description of the API, with the right each operation needs",
        "operationId": "get_v1_admin_api-reference",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "administer_system",
        "area": "Admin › API register",
        "audience": "people",
        "used_by": "admin/page.ts; admin/section.ts; apiReference.ts",
        "reason": "",
        "decision": "D-184",
        "group": "Admin"
      }
    },
    "/v1/investigations/{investigation_id}/dossiers/{dossier_id}/entries/{entry_id}/version": {
      "put": {
        "summary": "Moves the version of a cited dossier that an entry uses",
        "operationId": "put_v1_investigations_investigation_id_dossiers_dossier_id_entries_entry_id_version",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "work_graph",
        "area": "Dossiers",
        "audience": "people",
        "used_by": "",
        "reason": "no ruling: census not settled (seat 2 001); for the owner",
        "decision": "",
        "group": "Cases"
      }
    },
    "/v1/investigations/{investigation_id}/people/{node_id}/bring": {
      "post": {
        "summary": "Brings a record of another case into this case, as a copy drawn on the person's own sketch",
        "operationId": "post_v1_investigations_investigation_id_people_node_id_bring",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "submit_data",
        "area": "Search",
        "audience": "people",
        "used_by": "",
        "reason": "kept for the person page (W2), which calls it once W2 merges (the owner, 22 December 2026)",
        "decision": "D-436; ADR-143 Amendment 14; 0.7.6 item S.3",
        "group": "Cases"
      }
    },
    "/v1/investigations/{investigation_id}/submissions/{item_id}/reject": {
      "post": {
        "summary": "Rejects a submitted item back to Added, with a reason",
        "operationId": "post_v1_investigations_investigation_id_submissions_item_id_reject",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "work_graph",
        "area": "Submitted data",
        "audience": "people",
        "used_by": "",
        "reason": "no ruling: census not settled (seat 2 001); for the owner",
        "decision": "ADR-145 Amendment 30",
        "group": "Load data"
      }
    },
    "/v1/map/tiles/{provider_id}/{z}/{x}/{y}": {
      "get": {
        "summary": "Gives a map tile from a hosted provider without exposing its credential",
        "operationId": "get_v1_map_tiles_provider_id_z_x_y",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": null,
        "area": "Maps and sites",
        "audience": "outside map display",
        "used_by": "",
        "reason": "Published contract: called by the map display in the browser (tile requests)",
        "decision": "",
        "group": "Cases"
      }
    },
    "/v1/runs": {
      "post": {
        "summary": "Starts a run of a deployed pipeline for an outside orchestrator",
        "operationId": "post_v1_runs",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": null,
        "area": "Pipelines",
        "audience": "outside scheduler",
        "used_by": "summaries.ts; caseBrief.ts; conduit.ts; conduit_client.py; census.py",
        "reason": "",
        "decision": "ADR-141 decision 9",
        "group": "Load data"
      }
    },
    "/v1/runs/{run_id}": {
      "get": {
        "summary": "Shows one external run's status, for the client that started it",
        "operationId": "get_v1_runs_run_id",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": null,
        "area": "Pipelines",
        "audience": "outside scheduler",
        "used_by": "documentFindings.ts; pipelineEditing.ts; pipelinePreview.ts; conduit_client.py",
        "reason": "",
        "decision": "ADR-141 decision 9",
        "group": "Load data"
      }
    },
    "/v1/investigations": {
      "get": {
        "summary": "Lists the cases the person holds a level on",
        "operationId": "get_v1_investigations",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "work_graph",
        "area": "Cases",
        "audience": "people",
        "used_by": "account.ts; alertQueue.ts; caseHistoryAll.ts; cases.ts; document.ts; documentDesignate.ts; documentFindings.ts; dossiers.ts; explore.ts; graphTimeline.ts; home.ts; liveGraph.ts; mayDo.ts; patterns.ts; places.ts; rule.ts; search.ts; sitePlans.ts; strength.ts; trends.ts; viewResolution.ts; browser module via forward.ts; ask-post.test.ts (test); liveExpand.ts; liveInspector.ts; summaries.ts",
        "reason": "",
        "decision": "",
        "group": "Cases"
      },
      "post": {
        "summary": "Creates a case",
        "operationId": "post_v1_investigations",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "create_case",
        "area": "Cases",
        "audience": "people",
        "used_by": "cases.ts; browser module via forward.ts; liveExpand.ts; liveInspector.ts; account.ts; summaries.ts; alertQueue.ts",
        "reason": "",
        "decision": "ADR-052",
        "group": "Cases"
      }
    },
    "/v1/datasets/{dataset_id}/held-rows": {
      "get": {
        "summary": "Lists the rows of a dataset that a check held on a load, at or below the reader's marking",
        "operationId": "get_v1_datasets_dataset_id_held-rows",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "decide_held_rows",
        "area": "Pipelines",
        "audience": "people",
        "used_by": "heldRows.ts; home.ts; homeData.ts",
        "reason": "",
        "decision": "ADR-140 Amendment 26",
        "group": "Load data"
      }
    },
    "/v1/admin/cases": {
      "get": {
        "summary": "Lists the live cases of the administrator's unit with their dataset, unit and Authors",
        "operationId": "get_v1_admin_cases",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": "administer_system",
        "area": "Admin › Cases",
        "audience": "people",
        "used_by": "admin/page.ts; admin/section.ts; cases.ts",
        "reason": "",
        "decision": "",
        "group": "Admin"
      }
    },
    "/v1/me": {
      "get": {
        "summary": "Shows the signed-in person's own details",
        "operationId": "get_v1_me",
        "parameters": [],
        "responses": {
          "200": {
            "description": "Successful Response"
          }
        },
        "x-osprey-right": null,
        "area": "Account",
        "audience": "people",
        "used_by": "account.ts; admin/page.ts; alert.ts; boards.ts; cases.ts; documentFindings.ts; frontDoor.ts; home.ts; markingStrip.ts; ruleDraft.ts; sourceGovernance.ts; strength.ts; studio.ts; welcome.ts; browser module via forward.ts; pipeline-canvas-edit.test.ts (test); dashboards.ts; people.ts; summaries.ts",
        "reason": "",
        "decision": "ADR-148 Amendment 8",
        "group": "Everything else"
      }
    }
  }
};
export const REGISTER_ROUTES = 13;
