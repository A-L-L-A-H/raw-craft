package httpapi

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"

	"github.com/craft-universe/craft-control-plane/internal/brain"
	"github.com/craft-universe/craft-control-plane/internal/config"
	"github.com/craft-universe/craft-control-plane/internal/contracts"
	"github.com/craft-universe/craft-control-plane/internal/oidc"
	"github.com/craft-universe/craft-control-plane/internal/telemetry"
	"github.com/craft-universe/craft-control-plane/internal/webhook"
)

// maxTasksPerPush is how many tasks one push of the brain may carry.
//
// A push used to carry as many tasks as its body held — so a push of
// two hundred thousand tasks was accepted, and the memory of the plane
// grew with it.
const maxTasksPerPush = 10000

// maxTasksPerPull is how many tasks one pull of the brain may answer
// with.
//
// A pull used to answer with every task the plane held — so one pull
// could hand out everything the plane had, in one answer.
const maxTasksPerPull = 10000

// randomHex returns n random bytes as a hexadecimal string.
//
// The pattern is the one the other packages of this control plane use for
// their identifiers.
func randomHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// requestID returns the identifier of a request.
//
// A request that arrives without one is given an identifier of its own, so
// two requests that happen at the same time can be told apart in the logs
// and in the traces. The format is the one the Fastify data plane uses, so a
// request that crosses the two planes carries the same identifier on both
// sides of the crossing.
func requestID(incoming string) string {
	trimmed := strings.TrimSpace(incoming)
	if trimmed != "" && len(trimmed) <= 64 {
		return trimmed
	}
	return "req_" + randomHex(6)
}

type Server struct {
	cfg      config.Config
	oidc     *oidc.Provider
	webhooks *webhook.Hub
	otel     *telemetry.Collector
	brain    *brain.SyncStore
	mux      *http.ServeMux
}

func NewServer(cfg config.Config) *Server {
	s := &Server{
		cfg:      cfg,
		oidc:     oidc.NewProvider(cfg.OidcIssuer, cfg.OidcSigningKey),
		webhooks: webhook.NewHub(cfg.WebhookSigningSecret),
		otel:     telemetry.NewCollector(),
		brain:    brain.NewSyncStore(),
		mux:      http.NewServeMux(),
	}
	s.registerRoutes()
	return s
}

func (s *Server) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		reqID := requestID(r.Header.Get("X-Request-Id"))
		w.Header().Set("X-Request-Id", reqID)
		s.mux.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Craft-Plane", "go-control-plane")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func bearerToken(r *http.Request) string {
	auth := r.Header.Get("Authorization")
	if !strings.HasPrefix(auth, "Bearer ") {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(auth, "Bearer "))
}

func (s *Server) authenticate(r *http.Request) (*oidc.Claims, bool) {
	tok := bearerToken(r)
	if tok == "" {
		return nil, false
	}
	if s.cfg.IngestToken != "" && subtle.ConstantTimeCompare([]byte(tok), []byte(s.cfg.IngestToken)) == 1 {
		// The token of the ingest is a service, and a service is not an
		// administrator.
		//
		// It used to be given the role of an administrator — so anybody
		// who held the shared token could register webhooks and ask
		// whether a token was good. The edge worker gives the very same
		// token the role of a service, so the two planes have to agree.
		return &oidc.Claims{
			Sub:  "service:craft-gateway",
			Name: "CRAFT Gateway Service",
			Role: "Service",
		}, true
	}
	claims, err := s.oidc.VerifyJWT(tok)
	if err != nil {
		return nil, false
	}
	return claims, true
}

// demoOperator is the operator of a demo account of the workspace.
//
// They are the same ones the TypeScript plane seeds, so a client that
// signs in as a demo operator is the same operator on both planes.
func demoOperator(id string) (oidc.Principal, bool) {
	switch id {
	case "usr-mina":
		return oidc.Principal{
			ID:    "usr-mina",
			Email: "mina@craft.os",
			Name:  "Mina Kobayashi",
			Role:  "Admin",
		}, true
	case "usr-taro":
		return oidc.Principal{
			ID:    "usr-taro",
			Email: "taro@craft.os",
			Name:  "Taro Nakamura",
			Role:  "Director",
		}, true
	case "usr-kade":
		return oidc.Principal{
			ID:    "usr-kade",
			Email: "kade@craft.os",
			Name:  "Kade Rivera",
			Role:  "Engineer",
		}, true
	default:
		return oidc.Principal{}, false
	}
}

func isPrivilegedRole(role string) bool {
	return role == "Admin" || role == "Director" || role == "SecOps"
}

func (s *Server) registerRoutes() {
	s.mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		sv, err := contracts.VerifyBundleIntegrity()
		schemaVer := "unknown"
		masterChecksum := ""
		contractsValid := err == nil
		if sv != nil {
			schemaVer = sv.SchemaVersion
			masterChecksum = sv.MasterChecksum
		}
		// The secrets that are not there are named.
		//
		// The server invents a secret when the environment names none — so
		// every restart invalidates every token and every signature of a
		// webhook, and the subscriber cannot check the signature of the
		// delivery. The health used to say "ok" all the same, so nothing
		// said so.
		//
		// The edge worker reports the very same thing the same way.
		missingSecrets := []string{}
		if len(s.cfg.OidcSigningKey) == 0 {
			missingSecrets = append(missingSecrets, "OIDC_SIGNING_KEY")
		}
		if len(s.cfg.WebhookSigningSecret) == 0 {
			missingSecrets = append(missingSecrets, "WEBHOOK_SIGNING_SECRET")
		}
		status := "ok"
		if len(missingSecrets) > 0 {
			status = "degraded"
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":         status,
			"plane":          "control-plane",
			"runtime":        "go",
			"issuer":         s.cfg.OidcIssuer,
			"schemaVersion":  schemaVer,
			"masterChecksum": masterChecksum,
			"contractsValid": contractsValid,
			"missingSecrets": missingSecrets,
			"capabilities":   []string{"oidc-pkce", "hmac-webhooks", "otel-ingest", "hlc-brain-sync", "openapi-3.1"},
		})
	})

	// 1. Centralized OIDC Provider
	s.mux.HandleFunc("GET /api/control-plane/.well-known/openid-configuration", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, s.oidc.Discovery())
	})
	s.mux.HandleFunc("GET /api/control-plane/.well-known/jwks.json", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, s.oidc.JWKS())
	})
	s.mux.HandleFunc("POST /api/control-plane/oauth/authorize", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			ClientID            string `json:"clientId"`
			RedirectURI         string `json:"redirectUri"`
			CodeChallenge       string `json:"codeChallenge"`
			CodeChallengeMethod string `json:"codeChallengeMethod"`
			Scope               string `json:"scope"`
			DemoUserID          string `json:"demoUserId"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON body"})
			return
		}

		// The caller is a token, or a demo operator.
		//
		// The TypeScript plane accepts a demo operator for the bootstrap of
		// the workspace, and the coding agent uses it — so the Go plane
		// accepts it too. It did not, so the agent could never obtain a
		// code from the plane that is deployed on its own, and every sync
		// of the agent failed with a refusal it could not act on.
		var principal oidc.Principal
		ok := false
		if claims, found := s.authenticate(r); found {
			principal = oidc.Principal{
				ID:    claims.Sub,
				Email: claims.Email,
				Name:  claims.Name,
				Role:  claims.Role,
			}
			ok = true
		}
		if !ok && req.DemoUserID != "" {
			if demo, found := demoOperator(req.DemoUserID); found {
				principal = demo
				ok = true
			}
		}
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required to authorize OIDC client"})
			return
		}

		code, err := s.oidc.IssueAuthorizationCode(
			req.ClientID, req.RedirectURI, req.CodeChallenge, req.CodeChallengeMethod, req.Scope,
			principal,
		)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"code": code})
	})
	s.mux.HandleFunc("POST /api/control-plane/oauth/token", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Code         string `json:"code"`
			ClientID     string `json:"clientId"`
			RedirectURI  string `json:"redirectUri"`
			CodeVerifier string `json:"codeVerifier"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON body"})
			return
		}
		tokens, err := s.oidc.ExchangeCode(req.Code, req.ClientID, req.RedirectURI, req.CodeVerifier)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, tokens)
	})
	s.mux.HandleFunc("GET /api/control-plane/oauth/userinfo", func(w http.ResponseWriter, r *http.Request) {
		claims, ok := s.authenticate(r)
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired token"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"sub": claims.Sub, "email": claims.Email, "name": claims.Name,
			"role": claims.Role, "scope": claims.Scope, "iss": claims.Iss,
		})
	})
	s.mux.HandleFunc("POST /api/control-plane/oauth/revoke", func(w http.ResponseWriter, r *http.Request) {
		claims, ok := s.authenticate(r)
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid token"})
			return
		}
		// The ingest token names no session, so nothing can be revoked for
		// it. It used to be answered with a revocation that never happened.
		if claims.Jti == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{
				"error": "the token names no session to revoke",
			})
			return
		}
		s.oidc.Revoke(claims.Jti)
		writeJSON(w, http.StatusOK, map[string]any{"revoked": true, "jti": claims.Jti})
	})
	// The introspection of a token.
	//
	// The document of the discovery names the endpoint, and it was never
	// implemented, so a resource server had no way of asking whether a
	// token is still good.
	s.mux.HandleFunc("POST /api/control-plane/oauth/introspect", func(w http.ResponseWriter, r *http.Request) {
		// The introspection says whether a token is good, so it is an
		// oracle. Only a role that may look at the sessions may ask it.
		//
		// The edge worker refuses this outright, and the two planes must
		// agree.
		claims, ok := s.authenticate(r)
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{
				"error": "authentication required to introspect a token",
			})
			return
		}
		if !isPrivilegedRole(claims.Role) {
			writeJSON(w, http.StatusForbidden, map[string]string{
				"error": "Admin, Director, or SecOps role required to introspect a token",
			})
			return
		}

		var req struct {
			Token string `json:"token"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON body"})
			return
		}
		if strings.TrimSpace(req.Token) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "a token is required"})
			return
		}
		claims, err := s.oidc.VerifyJWT(req.Token)
		if err != nil || claims == nil {
			// The standard says a token that is not good is not an error, it
			// is an answer that says the token is not active.
			writeJSON(w, http.StatusOK, map[string]any{"active": false})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"active": true,
			"sub":    claims.Sub, "email": claims.Email, "name": claims.Name,
			"role": claims.Role, "scope": claims.Scope, "aud": claims.Aud,
			"iss": claims.Iss, "jti": claims.Jti, "iat": claims.Iat, "exp": claims.Exp,
			"token_type": "Bearer",
		})
	})

	// 2. SSRF-Guarded HMAC-SHA256 Webhook Hub
	s.mux.HandleFunc("POST /api/control-plane/webhooks/endpoints", func(w http.ResponseWriter, r *http.Request) {
		claims, ok := s.authenticate(r)
		if !ok || !isPrivilegedRole(claims.Role) {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "Admin, Director, or SecOps role required"})
			return
		}
		var req struct {
			WorkspaceID string   `json:"workspaceId"`
			URL         string   `json:"url"`
			Events      []string `json:"events"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON body"})
			return
		}
		if req.WorkspaceID == "" {
			req.WorkspaceID = "ws-studio-zero"
		}
		// The webhook is of one workspace.
		//
		// The name of the workspace was taken as it was — so a caller
		// could register a webhook in a workspace of its own making, and
		// the deliveries of that workspace would be a secret nobody had
		// to keep.
		if !contracts.WorkspaceKnown(req.WorkspaceID) {
			writeJSON(w, http.StatusForbidden, map[string]string{
				"error": fmt.Sprintf("The workspace %q is not one of this workspace.", req.WorkspaceID),
				"code":  "WORKSPACE_FORBIDDEN",
			})
			return
		}
		ep, secret, err := s.webhooks.Register(req.WorkspaceID, req.URL, req.Events)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"endpoint": ep, "signingSecret": secret})
	})
	s.mux.HandleFunc("GET /api/control-plane/webhooks/endpoints", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		// The endpoints are of one workspace.
		//
		// The name of the workspace used to be optional, and the list was
		// of every workspace when it was left out — so a caller of one
		// workspace read the addresses of the webhooks of every other one.
		workspaceID := strings.TrimSpace(r.URL.Query().Get("workspaceId"))
		if workspaceID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "workspaceId is required to list the webhook endpoints"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"endpoints": s.webhooks.ListEndpoints(workspaceID)})
	})
	s.mux.HandleFunc("POST /api/control-plane/webhooks/dispatch", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		var req struct {
			WorkspaceID string         `json:"workspaceId"`
			EventType   string         `json:"eventType"`
			Payload     map[string]any `json:"payload"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON body"})
			return
		}
		if req.WorkspaceID == "" {
			req.WorkspaceID = "ws-studio-zero"
		}
		// The deliveries are of one workspace.
		//
		// The name of the workspace was taken as it was — so a caller
		// could send the deliveries of a workspace of its own making, and
		// the deliveries of that workspace would be a secret nobody had
		// to keep.
		if !contracts.WorkspaceKnown(req.WorkspaceID) {
			writeJSON(w, http.StatusForbidden, map[string]string{
				"error": fmt.Sprintf("The workspace %q is not one of this workspace.", req.WorkspaceID),
				"code":  "WORKSPACE_FORBIDDEN",
			})
			return
		}
		deliveries, sig, ts := s.webhooks.Dispatch(req.WorkspaceID, req.EventType, req.Payload)
		writeJSON(w, http.StatusAccepted, map[string]any{"deliveries": deliveries, "signatureHeader": sig, "timestamp": ts})
	})
	s.mux.HandleFunc("POST /api/control-plane/webhooks/inbound/{source}", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(io.LimitReader(r.Body, 2<<20))
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "failed reading webhook body"})
			return
		}
		del, err := s.webhooks.ReceiveInbound(
			strings.TrimSpace(r.Header.Get("X-Craft-Workspace")),
			r.PathValue("source"),
			r.Header.Get("X-Craft-Event"),
			r.Header.Get("X-Craft-Timestamp"),
			r.Header.Get("X-Craft-Signature-256"),
			string(raw),
		)
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"accepted": true, "delivery": del})
	})
	s.mux.HandleFunc("GET /api/control-plane/webhooks/deliveries", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		// The deliveries are of one workspace.
		//
		// They used to be of every workspace — and they carry the whole
		// body of every delivery, so a caller of one workspace read the
		// work of every other one.
		workspaceID := strings.TrimSpace(r.URL.Query().Get("workspaceId"))
		if workspaceID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "workspaceId is required to list the webhook deliveries"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"deliveries": s.webhooks.ListDeliveries(workspaceID, 50)})
	})

	// 3. OTel Telemetry & HLC Brain Sync
	s.mux.HandleFunc("POST /api/control-plane/v1/traces", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		var payload map[string]any
		if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&payload); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid OTLP JSON"})
			return
		}
		accepted := s.otel.IngestTraces(payload)
		writeJSON(w, http.StatusAccepted, map[string]any{"acceptedSpans": accepted})
	})
	s.mux.HandleFunc("POST /api/control-plane/v1/metrics", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		var req struct {
			Metrics []telemetry.MetricRecord `json:"metrics"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid metrics JSON"})
			return
		}
		accepted := s.otel.IngestMetrics(req.Metrics)
		writeJSON(w, http.StatusAccepted, map[string]any{"acceptedMetrics": accepted})
	})
	// The logs of OTLP/JSON. The contract declares the endpoint, and it
	// was never implemented, so the signal was dropped.
	s.mux.HandleFunc("POST /api/control-plane/v1/logs", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		var payload map[string]any
		if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&payload); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid logs JSON"})
			return
		}
		accepted := s.otel.IngestLogs(payload)
		writeJSON(w, http.StatusAccepted, map[string]any{"acceptedLogs": accepted})
	})
	s.mux.HandleFunc("GET /api/control-plane/v1/logs", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"logs": s.otel.ListLogs(50)})
	})
	s.mux.HandleFunc("GET /api/control-plane/v1/dx/summary", func(w http.ResponseWriter, r *http.Request) {
		// The spans of the workspace are its own business, so a caller has
		// to say who it is before it can read them.
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		summary := s.otel.Summary()
		// The edge of the workspace is named, the way the other planes
		// name it — so a client reads the same shape whichever plane
		// answered.
		summary["edgeUpstreamConfigured"] = strings.TrimSpace(os.Getenv("CRAFT_EDGE_URL")) != ""
		writeJSON(w, http.StatusOK, summary)
	})
	s.mux.HandleFunc("POST /api/control-plane/v1/brain/sync/push", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		var req struct {
			Tasks []brain.SyncedTask `json:"tasks"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid Brain sync payload"})
			return
		}
		// A push carries a bounded number of tasks.
		//
		// It used to carry as many as the body held — so a push of two
		// hundred thousand tasks was accepted, and the memory of the
		// plane grew with it.
		if len(req.Tasks) > maxTasksPerPush {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{
				"error": fmt.Sprintf("A push carries at most %d tasks, but it carried %d.", maxTasksPerPush, len(req.Tasks)),
			})
			return
		}
		applied, stale := s.brain.Push(req.Tasks)
		writeJSON(w, http.StatusOK, map[string]any{"synced": true, "applied": applied, "ignoredStale": stale})
	})
	s.mux.HandleFunc("GET /api/control-plane/v1/brain/sync/pull", func(w http.ResponseWriter, r *http.Request) {
		// The tasks of the workspace are its own business, so a caller has
		// to say who it is before it can read them.
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		tasks := s.brain.Pull(r.URL.Query().Get("sinceHlc"))
		// The answer carries a bounded number of tasks.
		//
		// It used to carry every task the plane held — so one pull could
		// hand out everything the plane had, in one answer.
		if len(tasks) > maxTasksPerPull {
			tasks = tasks[:maxTasksPerPull]
		}
		writeJSON(w, http.StatusOK, map[string]any{"tasks": tasks, "count": len(tasks)})
	})
	s.mux.HandleFunc("GET /api/control-plane/v1/brain/status", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.authenticate(r); !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication required"})
			return
		}
		tasks := s.brain.Pull("")
		writeJSON(w, http.StatusOK, map[string]any{
			"syncedTasksCount": len(tasks),
			"dx":               s.otel.Summary(),
		})
	})
}
