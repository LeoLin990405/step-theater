export function OpenGraphPlaybill() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#12151C",
        color: "#E6E2D8",
        padding: "46px 48px 34px",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 520,
          height: 520,
          borderRadius: "50%",
          backgroundColor: "#E5A93B",
          opacity: 0.12,
          right: -150,
          top: -210,
        }}
      />
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid #2B3242",
          paddingBottom: 22,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 30, fontWeight: 700 }}>Step Theater</span>
          <span style={{ fontSize: 16, color: "#9BA3B0", marginTop: 4 }}>
            Interactive mystery stage
          </span>
        </div>
        <div
          style={{
            display: "flex",
            border: "1px solid #E5A93B",
            color: "#E5A93B",
            padding: "10px 16px",
            fontSize: 16,
          }}
        >
          Live · Step 5
        </div>
      </header>

      <main style={{ display: "flex", flex: 1, gap: 34, marginTop: 32 }}>
        <section
          style={{
            width: "62%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "#EAE4D7",
            color: "#1B1E24",
            padding: "34px 38px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 16, color: "#6B6255" }}>A Mid-Century cinema dossier</span>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontFamily: "serif",
                fontSize: 72,
                lineHeight: 1.06,
                fontWeight: 700,
                margin: "18px 0 0",
              }}
            >
              <span>Every clue</span>
              <span>is a cue.</span>
            </div>
          </div>
          <p style={{ fontSize: 22, lineHeight: 1.4, margin: 0 }}>
            Question the cast. Present evidence. Let Step 5 direct the consequences.
          </p>
        </section>

        <section style={{ width: "38%", display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              border: "1px solid #2B3242",
              padding: 20,
            }}
          >
            <span style={{ fontSize: 14, color: "#E5A93B" }}>Case file 01</span>
            <span style={{ fontFamily: "serif", fontSize: 30, lineHeight: 1.1 }}>
              The Last Signal on Deck 4
            </span>
            <span style={{ fontSize: 16, color: "#9BA3B0" }}>3 suspects · 6 clues · 15 turns</span>
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            {[
              ["V", "#E5A93B"],
              ["L", "#C94038"],
              ["R", "#9BA3B0"],
            ].map(([initial, color]) => (
              <div
                key={initial}
                style={{
                  width: "33%",
                  height: 118,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: `1px solid ${color}`,
                  backgroundColor: "#1A1F29",
                  color,
                  fontFamily: "serif",
                  fontSize: 46,
                }}
              >
                {initial}
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              marginTop: "auto",
              borderLeft: "4px solid #C94038",
              paddingLeft: 16,
              fontSize: 18,
              lineHeight: 1.4,
            }}
          >
            Every statement can become a contradiction.
          </div>
        </section>
      </main>

      <footer
        style={{
          display: "flex",
          justifyContent: "space-between",
          borderTop: "1px solid #2B3242",
          paddingTop: 18,
          marginTop: 28,
          fontSize: 16,
          color: "#9BA3B0",
        }}
      >
        <span>No login. No chat bubbles.</span>
        <span>StepUp Hackathon 2026</span>
      </footer>
    </div>
  );
}
