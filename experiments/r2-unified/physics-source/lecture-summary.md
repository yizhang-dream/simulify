# Lecture 24 · Chapter 35: Wave Optics (cont’d)

Westlake University · `2610PHY1009 大学物理A（下）` · General Physics II · Canvas course `2183` · Fall 2026, section 1208 · Dr. Jing Wang.

**Thursday, November 26, 2026, 16:10–17:45 China time, E13-209, Yungu campus.** Week 13 runs November 23–29. The deck title is **Interference, Diffraction, and Polarization**. The teacher’s SharePoint folder `2183-lecture-notes` supplies the 40-page [day24_diffraction.pdf](day24_diffraction.pdf). Page numbers below refer to the PDF, starting at 1.

## How the date was established

- The academic calendar identifies December 3 as week 14 and November 23–29 as week 13. AMS lists General Physics II on Monday, November 23 and Thursday, November 26. The November 26 slot is 16:10–17:45.
- The professor’s Day 21 and Day 22 announcements explicitly put Exam 2 on Monday, November 23, 13:30–15:30, in E13-209. The share’s Day 23 entry is an empty exam marker. The dated slide announcements supersede the tentative syllabus’s November 19 exam date.
- Day 24 says Assignment 09 will be posted later that day and that Exam 2 will be returned by the following Monday. Day 25 says Assignment 09 is due that Thursday. Canvas confirms the due date as Thursday, December 3 at 16:10, and AMS lists the intervening Monday class on November 30. Day 24 fits the November 26 slot between the exam and Day 25. The Day 24 deck has no printed class date. Its PDF metadata records export at 01:24 China time on November 27, after the Thursday teaching slot. Day 25’s PDF was exported November 30 China time and belongs to week 14.

## Page-by-page notes

### Thin-film interference · pp. 1–9

| Page | Content |
| --- | --- |
| 1 | Assignment 09 will be posted later that day. Presentations are December 7 and 14. The December 7 presenters have a November 30 proposal deadline. Quiz 4 on RLC circuits and Exam 2 are scheduled for return by the following Monday. |
| 2 | Chapter 35 title slide. Interference, diffraction, and polarization. |
| 3 | Case 1, parallel interfaces. Two reflected rays `a,b` interfere at infinity or after a converging lens. The drawing labels outside, film, and substrate indices $n_1,n_2,n_3$, thickness $e$, incidence angle $i$, and refraction angle $r$. It asks what changes for interference between transmitted rays `a′,b′`. |
| 4 | Case 2 asks for the pattern from a plane film and a converging lens with a focal-plane screen. A half-reflecting mirror directs source light onto the film. The photograph shows concentric equal-inclination fringes. Different ray inclinations map to different radii in the focal plane. |
| 5 | Transmission enhancement uses an intermediate coating index $n_0<n_c<n$ and destructive interference of reflections at normal incidence. Reflection-enhancement diagrams show a coated surface and a multilayer stack. |
| 6 | The anti-reflection slide separates phase and amplitude conditions. Both reflections go from lower to higher index and each incurs a half-wave phase loss, so the relative reflection term vanishes. The example uses $\lambda=550\,\mathrm{nm}$ and $n_f=1.38$. |
| 7 | Case 3 asks how to obtain fringes from a wedge of index $n$. The slide applies the thin-film result at normal incidence with a spatially varying thickness $e$. |
| 8 | Air-wedge diagram at normal incidence. Thickness increases along the wedge and successive fringes of the same type mark equal increments in $e$. The equation and diagram labels use differing bright/dark conventions, discussed below. |
| 9 | Case 4 asks for the pattern under a curved surface. The diagram shows a lens with radius of curvature $R$ over a flat plate, radial coordinate $r$ from contact $O$, and two reflected paths. The photograph shows concentric Newton’s rings. |

**Parallel film (p. 3).** The lecturer uses $\delta$ for optical path difference including the reflection phase contribution, expressed as an equivalent length $\delta'\in\{0,\lambda/2\}$.

$$
\begin{aligned}
\delta&=n_2(AB+BC)-n_1AD+\delta'\\
&=2n_2\frac{e}{\cos r}-2n_1e\tan r\sin i+\delta'\\
&=2e\sqrt{n_2^2-n_1^2\sin^2 i}+\delta',
\qquad n_1\sin i=n_2\sin r .
\end{aligned}
$$

The bright condition is $\delta=k\lambda$ and the dark condition is $\delta=(2k+1)\lambda/2$. The slide starts $k$ at 1 for bright and 0 for dark. The square-root term is $n_2\cos r$ by Snell’s law. Equal thickness and varying $i$ produce the equal-inclination fringes on p. 4. Fixed $i$ and varying thickness produce the equal-thickness fringes on pp. 7–9.

**Coatings (pp. 5–6).** Page 5 uses $2n_ce=(2k+1)\lambda/2$ with a minimum of $2n_ce=\lambda/2$. Page 6 switches to film index $n_f$ and thickness $d$. With $n_1=1$ and $n_1<n_f<n_2$, it gives $\Delta=2n_fd$, $2n_fd=(m+\tfrac12)\lambda$, and $d_{\min}=\lambda/(4n_f)$. Complete cancellation also requires equal reflected amplitudes, giving $n_f=\sqrt{n_1n_2}$ at normal incidence. The example yields about $100\,\mathrm{nm}$. The slide requires a film much thinner than the coherence length and notes that other wavelengths cancel only partially.

**Wedge (pp. 7–8).** Page 7 gives $\delta=2ne+\delta'$ at $i=0$. Page 8 uses $\delta=2e+\lambda/2$ for an air gap with one relative half-wave reflection shift. Subtracting successive same-type conditions gives $2\Delta e=\lambda$, hence $\Delta e=\lambda/2$. Page 8 places the equation $2e+\lambda/2=k\lambda$ beside labels for successive dark fringes. Applying the convention from pp. 3 and 7 instead gives $2e+\lambda/2=(k+\tfrac12)\lambda$ for dark reflected fringes. That predicts a dark contact at $e=0$ and a thickness difference of $\lambda/4$ between an adjacent bright–dark pair.

### From rays to wavefronts · pp. 10–21

| Page | Content |
| --- | --- |
| 10 | Diffraction spreads light into the geometric shadow of an aperture or obstacle, most visibly at sizes comparable to $\lambda$. Fresnel diffraction has a source or screen at finite distance. The course treats Fraunhofer diffraction with both effectively at infinity. |
| 11 | Young’s 1801 interference experiment and the French Academy’s 1818 competition on the nature of light. |
| 12 | Fermat’s principle in the slide’s least-time wording. In a homogeneous medium the speed is fixed, so the straight path minimizes the transit time. |
| 13 | Fermat reflection derivation. Vary the point of reflection $y$, set $dt/dy=0$, and use the two resulting leg ratios as $\sin\theta_i$ and $\sin\theta_R$. Equal sines give equal angles. |
| 14 | Diagram-only Fermat refraction derivation. Vary interface crossing $x$, sum the two travel times at speeds $v_i,v_t$, and apply stationarity to get Snell’s law. |
| 15 | Poisson argued that Fresnel’s wave model predicts an axial bright spot in the shadow of a circular object lit by a point source. Arago observed the central spot. |
| 16 | Huygens–Fresnel. Each point of a wavefront emits mutually coherent wavelets. Sum their phasors at $P$. For the small angles of the course, the obliquity factor is $K(\theta)\approx1$. |
| 17 | Frequency $f$ is fixed across the interface. With $v_j=\lambda_j f=c/n_j$, one has $\lambda_1/\lambda_2=v_1/v_2=n_2/n_1$ and $\lambda_1n_1=\lambda_2n_2$. The slide writes $n=\lambda/\lambda_n$ for the vacuum-to-medium wavelength ratio. |
| 18 | Refraction diagram. $\sin\theta_2/\sin\theta_1=v_2/v_1$, hence $n_1\sin\theta_1=n_2\sin\theta_2$. |
| 19 | Huygens reflection construction. $AB$ is the incident front. The slide uses $\cos\gamma=BC/AC$, $\cos\gamma'=AD/AC$, and $AD=BC$. With $\gamma=90^\circ-\theta_i$ and $\gamma'=90^\circ-\theta_r$, equality gives $\theta_i=\theta_r$. |
| 20 | Huygens refraction construction. In $\Delta t$, the incident front advances $BC=v_1\Delta t$ and the transmitted wavelet expands to $AD=v_2\Delta t$. Thus $\sin\theta_1=BC/AC$ and $\sin\theta_2=AD/AC$, giving Snell’s law. |
| 21 | Diagram-only time sequence. Successive points of the incident front meet the interface at different instants. The envelope of the growing wavelets in medium 2 forms the refracted front. |

The stationary-time calculation for the reflection drawing on p. 13 is

$$
t=\frac{\sqrt{h_1^2+y^2}+\sqrt{h_2^2+(w-y)^2}}{c},\qquad
\frac{dt}{dy}=0\;\Longrightarrow\;
\frac{y}{\sqrt{h_1^2+y^2}}=\frac{w-y}{\sqrt{h_2^2+(w-y)^2}}.
$$

In the refraction drawing on p. 14, source $S$ and observation point $P$ lie distances $h$ and $b$ from the interface. Their total horizontal displacement is $a$. The crossing point $O$ lies horizontally $x$ from $S$.

$$
t=\frac{SO}{v_i}+\frac{OP}{v_t}=\frac{\sqrt{h^2+x^2}}{v_i}+\frac{\sqrt{b^2+(a-x)^2}}{v_t},\qquad
\frac{\partial t}{\partial x}=0\;\Longrightarrow\;
\frac{\sin\theta_i}{v_i}=\frac{\sin\theta_t}{v_t}\;\Longrightarrow\;n_i\sin\theta_i=n_t\sin\theta_t.
$$

### Fraunhofer diffraction · pp. 22–32

| Page | Content |
| --- | --- |
| 22 | Screen diagram at distance $L$. A wide central single-slit bright fringe is flanked by weaker, narrower side maxima alternating with dark fringes. |
| 23 | Divide the slit into half-wave zones for viewing angle $\theta$. An even number cancels pairwise. An odd number suggests an approximate off-axis maximum. The slide writes the exact side-maxima equation as $\tan\alpha=\alpha$. |
| 24 | Pairwise cancellation for 2, 4, and 6 half-wave zones gives $\sin\theta_{\rm dark}=\pm\lambda/a,\pm2\lambda/a,\pm3\lambda/a$. |
| 25 | The screen photograph and ray drawing accompany the general dark-fringe result, $\sin\theta_{\rm dark}=m\lambda/a$ for $m=\pm1,\pm2,\ldots$. |
| 26 | Concept check asks what halving the slit width does to the central bright fringe. |
| 27 | The highlighted answer is (a), it becomes wider. The first minima move to larger $\lvert\sin\theta\rvert$. |
| 28 | Single-slit intensity is the squared sinc envelope. Defines $a$ as slit width, $\lambda$ as wavelength, $\theta$ from the slit normal, and $I_{\max}$ on axis. |
| 29 | Derives the envelope by integrating the coherent phasor field across the slit. The slide calls its dimensionless phase variable $\beta$. |
| 30 | Multiplies the two-slit cosine-squared fringe factor by the single-slit diffraction envelope. The drawing marks the narrow interference fringes and broad envelope minima. |
| 31 | A missing order occurs where a two-slit principal interference order coincides with a single-slit zero. The slide’s example is $d=6a$. |
| 32 | Graph-only comparison for $N=2,3,4,5,10$ slits. Increasing $N$ sharpens the principal maxima and yields weaker secondary maxima between them. The dashed envelope represents diffraction by each finite-width slit. |

**Half-wave zones (pp. 23–25).** The path difference across the slit width is $a\sin\theta$. At $a\sin\theta=k\lambda$, an even number of zones with adjacent phase difference $\pi$ sums to zero. Approximate side maxima satisfy $a\sin\theta\approx(2k+1)\lambda/2$. The p. 23 symbol $\alpha$ and p. 29 symbol $\beta$ refer to the same phase argument. The central maximum sits at zero and is evaluated by the sinc limit. For p. 26’s check, the angular width between the first dark fringes is $2\arcsin(\lambda/a)$ when they exist. It approximately doubles on halving $a$ in the small-angle regime.

**Single-slit phasor integral (pp. 28–29).** For position $y$ measured from the slit center, the lecturer uses $\Delta(y)=y\sin\theta$, $\phi(y)=(2\pi/\lambda)\Delta(y)$, and $dE=Ce^{i\phi(y)}dy$. Here $C$ is constant for uniform illumination and $i$ in the exponent is the imaginary unit. Integrating $\exp[i(2\beta/a)y]$ over the slit gives

$$
\begin{aligned}
\beta&=\frac{\pi a\sin\theta}{\lambda},\\
E(\theta)&=C\int_{-a/2}^{a/2}\exp\!\left(i\frac{2\pi}{\lambda}y\sin\theta\right)dy
=C\frac{e^{i\beta}-e^{-i\beta}}{i(2\beta/a)}=Ca\frac{\sin\beta}{\beta},\\
I(\theta)&=I_{\max}\left(\frac{\sin\beta}{\beta}\right)^2.
\end{aligned}
$$

At $\theta=0$, $E=Ca$ and $I=I_{\max}$. Differentiating the envelope away from its zeros gives $\beta\cos\beta=\sin\beta$, the side-maxima condition from p. 23.

**Two slits and missing orders (pp. 30–31).** For slits of width $a$ and center separation $d$, the slide uses

$$
I=I_{\max}\cos^2\!\left(\frac{\pi d\sin\theta}{\lambda}\right)
\left[\frac{\sin(\pi a\sin\theta/\lambda)}{\pi a\sin\theta/\lambda}\right]^2.
$$

An order $d\sin\theta=m\lambda$ vanishes when it also satisfies the single-slit minimum $a\sin\theta=k\lambda$, so $m/k=d/a$. For the slide’s $d=6a$, the accessible orders among $m=\pm6,\pm12,\ldots$ go missing.

### Polarization and intensity · pp. 33–40

| Page | Content |
| --- | --- |
| 33 | Repeats the Chapter 35 title ahead of polarization. |
| 34 | Three prompts. Why do polarized sunglasses reduce glare from water? Why does transmission change as two polarizers rotate relative to one another? How does the vibration direction affect superposition and interference? |
| 35 | Polarization describes the electric field’s transverse vibration. $\mathbf E$, $\mathbf B$, and propagation direction $\mathbf k$ are mutually perpendicular. The drawing shows the electric field in the plane normal to propagation. |
| 36 | Linear polarization oscillates along a fixed axis. The electric-field tip traces a circle or ellipse for circular or elliptical polarization. Natural light has no preferred transverse direction or fixed phase relation. Partially polarized light is described as a mixture of natural and linearly polarized light. |
| 37 | Independent thermal emitters supply randomly oriented wave trains. Natural light is statistically equivalent to two orthogonal incoherent components of intensity $I_0/2$ each. Their intensities add. |
| 38 | An ideal polarizer transmits the electric-field component along its transmission axis. It passes half the intensity of natural light, yielding linear polarization. For a linearly polarized input, a rotating analyzer gives two maxima and two extinctions per turn. |
| 39 | Malus’s law, $I=I_0\cos^2\theta$. Here $I_0$ is the intensity entering the analyzer, already linearly polarized, and $\theta$ is the axis angle. The diagram labels the projection angle $\alpha$ and incident and transmitted fields $\mathbf E_0$ and $\mathbf E$. |
| 40 | Example with natural-light input $I_0$. At $30^\circ$ between two polarizers, $I=(I_0/2)\cos^2 30^\circ=3I_0/8$. Crossed axes give zero. Inserting a $45^\circ$ polarizer between them gives $(I_0/2)\cos^2 45^\circ\cos^2 45^\circ=I_0/8$, because the intermediate sheet sets a new transmitted polarization direction. |

## Homework connection

Canvas Assignment09 (`9831`) is due December 3 at 16:10 China time. Its attachment `General Physics Assignment09_fa26.docx` (Canvas file `210783`) confirms these problems. The deck announces the assignment on p. 1 and gives the slit-width check and polarizer examples on pp. 26–27 and 40.

| Question | What it asks |
| --- | --- |
| Q1 | The attached image shows problems 61 and 62. Problem 61 is a Michelson fringe-rate problem with a heated glass rod. Problem 62 uses a Fresnel biprism to derive the virtual coherent-source separation $d=2aA(n-1)$ and calculate fringe spacing. |
| Q2 | Extend the single-slit minimum condition to oblique illumination. With the problem’s signed angle convention, $\sin\theta_{\rm dark}=m\lambda/a-\sin\beta$ for $m=\pm1,\pm2,\ldots$. Here $\beta$ is the incidence angle. |
| Q3 | Use a semicylindrical screen with $\lambda=501.5\,\mathrm{nm}$, $a=0.700\,\mu\mathrm m$, and $d=2.80\,\mu\mathrm m$. Find the interference orders, diffraction minima, coincident orders, visible fringes, and intensity of the last visible fringe relative to $I_{\max}$. |
| Q4 | Compute the transmitted fraction for three ideal polarizers when the middle axis is at $45^\circ$ to both crossed outer axes. This uses the same setup as p. 40. |

## Scope and verification

The timetable and slide announcements establish the class date. The extent covered live remains unverified. Math glyphs dropped by `pdftotext` and diagram-only content were checked against rendered pages. The downloaded PDF is 3,479,362 bytes and matches the current CanvasMirror copy byte for byte by SHA-256 (`98ae01551ef2934d55927017e1600e41ae06febfa4681d681ba42e07263058d9`).
