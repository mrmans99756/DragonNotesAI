export default function DragonLoader() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-8">
      <style>{`
        @keyframes dragonGlow {
          0%, 100% { filter: drop-shadow(0 0 8px hsl(var(--primary) / 0.6)) drop-shadow(0 0 20px hsl(var(--primary) / 0.3)); }
          50% { filter: drop-shadow(0 0 16px hsl(var(--primary) / 0.9)) drop-shadow(0 0 40px hsl(var(--primary) / 0.5)); }
        }
        @keyframes dragonFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        @keyframes fireShimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(400%); }
        }
        @keyframes dragonPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.7; }
        }
        .dragon-float {
          animation: dragonFloat 3s ease-in-out infinite, dragonGlow 3s ease-in-out infinite;
        }
        .fire-shimmer {
          animation: fireShimmer 1.8s ease-in-out infinite;
        }
        .dragon-pulse {
          animation: dragonPulse 1.8s ease-in-out infinite;
        }
      `}</style>

      {/* Dragon SVG */}
      <div className="dragon-float">
        <svg
          viewBox="0 0 320 240"
          width="220"
          height="165"
          xmlns="http://www.w3.org/2000/svg"
          fill="hsl(var(--primary))"
        >
          {/* Left wing (large, spread upward) */}
          <path d="M 148 148 Q 88 95 52 45 Q 68 78 72 102 Q 44 95 32 110 Q 58 115 74 130 Q 52 142 58 162 Q 82 148 112 158 Z" />

          {/* Right wing (behind body) */}
          <path d="M 175 140 Q 222 105 248 128 Q 220 130 210 148 Z" />

          {/* Body */}
          <ellipse cx="148" cy="163" rx="52" ry="30" />

          {/* Chest belly (lighter feel) */}
          <path d="M 118 175 Q 148 185 178 175 Q 172 195 148 198 Q 124 195 118 175 Z" opacity="0.85" />

          {/* Neck */}
          <path d="M 182 148 Q 208 125 218 105" stroke="hsl(var(--primary))" strokeWidth="22" fill="none" strokeLinecap="round" />

          {/* Head */}
          <ellipse cx="228" cy="90" rx="28" ry="18" transform="rotate(-15 228 90)" />

          {/* Snout */}
          <path d="M 248 78 Q 272 72 275 83 Q 270 95 252 98 L 242 88 Z" />

          {/* Jaw */}
          <path d="M 245 92 Q 268 95 270 100 Q 258 108 240 105 Z" />

          {/* Horn */}
          <path d="M 220 75 Q 224 52 233 55 Q 230 68 224 78 Z" />

          {/* Ear frill */}
          <path d="M 210 80 Q 200 65 208 62 Q 215 68 214 80 Z" />

          {/* Eye */}
          <circle cx="238" cy="84" r="4.5" fill="hsl(var(--background))" />
          <circle cx="239" cy="83" r="2.5" fill="hsl(var(--primary))" opacity="0.3" />

          {/* Back spines */}
          <path d="M 195 143 L 200 124 L 206 142 Z" />
          <path d="M 180 142 L 184 124 L 190 141 Z" />
          <path d="M 210 148 L 216 130 L 222 147 Z" />

          {/* Front leg */}
          <path d="M 132 188 L 124 218 L 134 220 Q 140 210 144 200 L 138 190 Z" />
          {/* Front claws */}
          <path d="M 122 218 L 116 225 M 130 222 L 128 228 M 137 221 L 138 227" stroke="hsl(var(--primary))" strokeWidth="3" fill="none" strokeLinecap="round" />

          {/* Back leg */}
          <path d="M 158 188 L 153 218 L 163 220 Q 168 210 170 200 L 163 190 Z" />
          {/* Back claws */}
          <path d="M 150 218 L 145 225 M 158 222 L 157 228 M 165 220 L 168 226" stroke="hsl(var(--primary))" strokeWidth="3" fill="none" strokeLinecap="round" />

          {/* Tail */}
          <path d="M 100 170 Q 65 178 42 195 Q 26 208 36 202 Q 55 192 68 178 Q 82 164 98 158 Q 108 154 108 164 Q 108 172 100 170 Z" />

          {/* Tail spike */}
          <path d="M 27 208 Q 18 218 22 220 Q 28 215 35 205 Z" />

          {/* Nostril */}
          <circle cx="268" cy="82" r="2" fill="hsl(var(--background))" opacity="0.6" />

          {/* Flame breath (subtle) */}
          <path d="M 272 88 Q 285 84 295 78 Q 290 86 298 90 Q 285 92 275 98" opacity="0.5" />
        </svg>
      </div>

      {/* Title */}
      <div className="text-center space-y-1">
        <h1
          className="text-2xl font-bold text-foreground tracking-wide"
          style={{ fontFamily: "Playfair Display, serif" }}
        >
          Session Chronicle
        </h1>
        <p className="text-sm text-muted-foreground dragon-pulse">Preparing your chronicle...</p>
      </div>

      {/* Dragon loading bar */}
      <div className="w-64 space-y-2">
        <div className="relative h-3 bg-muted rounded-full overflow-hidden border border-border">
          {/* Animated fill */}
          <div className="absolute inset-y-0 left-0 w-2/3 rounded-full bg-gradient-to-r from-primary/60 via-primary to-primary/80">
            {/* Fire shimmer overlay */}
            <div
              className="fire-shimmer absolute inset-0 w-1/4 bg-gradient-to-r from-transparent via-white/30 to-transparent rounded-full"
            />
          </div>
          {/* Scale texture dots */}
          <div className="absolute inset-0 flex items-center gap-3 px-2 pointer-events-none opacity-20">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="w-1 h-1 rounded-full bg-background shrink-0" />
            ))}
          </div>
        </div>

        {/* Small dragon silhouette walking at bar edge */}
        <div className="relative h-5">
          <div
            className="absolute"
            style={{ left: "calc(66.66% - 10px)", top: 0 }}
          >
            <svg viewBox="0 0 24 18" width="20" height="15" fill="hsl(var(--primary))">
              <path d="M 14 9 Q 17 6 19 5 Q 20 7 18 9 Q 16 10 14 10 Z" />
              <ellipse cx="10" cy="11" rx="6" ry="4" />
              <path d="M 13 8 Q 16 4 18 2 Q 17 5 16 7 Q 14 7 13 8 Z" />
              <path d="M 4 13 L 2 18 L 6 18 Z" />
              <path d="M 8 14 L 7 18 L 11 18 Z" />
              <path d="M 16 11 Q 10 14 6 16 Q 4 17 5 16 Q 8 14 10 12 Z" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
