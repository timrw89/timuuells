const menu = document.querySelector("#landing-menu");

if (menu) {
    const menuLinks = menu.querySelector(".landing-menu__links");
    const toggle = menu.querySelector(".landing-menu__toggle");
    const links = Array.from(menuLinks.querySelectorAll("a"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const collapseThreshold = 144;
    const webProjectsHeading = document.querySelector("#web-title");
    const hasPassedWebProjectsHeading = () => {
        const heading = webProjectsHeading.getBoundingClientRect();
        return heading.top + heading.height / 2 >= window.innerHeight / 2;
    };
    const letters = links.flatMap((link) => {
        const label = link.textContent.trim();
        link.setAttribute("aria-label", label);
        const letterElements = Array.from(label, (character) => {
            const letter = document.createElement("span");
            letter.className = "landing-menu__letter";
            letter.setAttribute("aria-hidden", "true");
            letter.textContent = character === " " ? "\u00a0" : character;
            return letter;
        });
        link.replaceChildren(...letterElements);
        return letterElements;
    });
    let flyingLetters = [];
    let flyingAnimations = [];
    let flightTimer;

    const setMenuOpen = (isOpen) => {
        menu.classList.toggle("is-open", isOpen);
        toggle.setAttribute("aria-expanded", String(isOpen));
        toggle.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
    };

    const getDocumentRect = (element) => {
        const rect = element.getBoundingClientRect();
        return {
            left: rect.left + window.scrollX,
            top: rect.top + window.scrollY,
            width: rect.width,
            height: rect.height
        };
    };

    const createFlightLetter = ({ letter, rect, style }, followsDocument = false) => {
        const flight = document.createElement("span");
        flight.className = "landing-menu__flight-letter";
        if (followsDocument) {
            flight.style.position = "absolute";
        }
        flight.textContent = letter.textContent;
        flight.style.left = `${rect.left}px`;
        flight.style.top = `${rect.top}px`;
        flight.style.fontFamily = style.fontFamily;
        flight.style.fontSize = style.fontSize;
        flight.style.fontWeight = style.fontWeight;
        flight.style.letterSpacing = style.letterSpacing;
        flight.style.lineHeight = style.lineHeight;
        flight.style.color = style.color;
        flight.style.textShadow = style.textShadow;
        flight.style.textTransform = style.textTransform;
        document.body.append(flight);
        flyingLetters.push(flight);
        return flight;
    };

    const clearLetterFlight = () => {
        window.clearTimeout(flightTimer);
        flyingAnimations.forEach((animation) => animation.cancel());
        flyingAnimations = [];
        flyingLetters.forEach((letter) => letter.remove());
        flyingLetters = [];
        menu.classList.remove("is-collapsing");
        menu.classList.remove("is-expanding");
    };

    const flyLettersToHamburger = (sources) => {
        if (reducedMotion.matches || typeof toggle.animate !== "function") {
            return;
        }

        const bars = Array.from(toggle.querySelectorAll("span"));
        const barGroups = bars.map(() => []);
        sources.forEach((source, index) => {
            barGroups[index % bars.length].push(source);
        });

        menu.classList.add("is-collapsing");
        const barRects = bars.map((bar) => bar.getBoundingClientRect());

        sources.forEach((source, index) => {
            const barIndex = index % bars.length;
            const slotIndex = Math.floor(index / bars.length);
            const target = barRects[barIndex];
            const fraction = (slotIndex + .5) / barGroups[barIndex].length;
            const { rect } = source;
            const flight = createFlightLetter(source);

            const targetX = target.left + target.width * fraction;
            const targetY = target.top + target.height / 2;
            const x = targetX - rect.left - rect.width / 2;
            const y = targetY - rect.top - rect.height / 2;
            const animation = flight.animate(
                [
                    { transform: "translate(0, 0) scale(1)", opacity: 1 },
                    { transform: `translate(${x}px, ${y}px) scale(.05)`, opacity: 0 }
                ],
                { duration: 520, delay: index * 7, easing: "ease-in", fill: "forwards" }
            );
            flyingAnimations.push(animation);
            animation.onfinish = () => flight.remove();
        });

        flightTimer = window.setTimeout(() => {
            menu.classList.remove("is-collapsing");
            flyingLetters = [];
            flyingAnimations = [];
        }, 1000);
    };

    const flyLettersFromHamburger = (barRects) => {
        if (reducedMotion.matches || typeof toggle.animate !== "function") {
            return;
        }

        menu.classList.add("is-expanding");
        const sources = letters.map((letter) => ({
            letter,
            rect: getDocumentRect(letter),
            style: window.getComputedStyle(letter)
        }));
        const barGroups = barRects.map(() => []);
        let remainingAnimations = sources.length;
        sources.forEach((source, index) => {
            barGroups[index % barRects.length].push(source);
        });

        sources.forEach((source, index) => {
            const barIndex = index % barRects.length;
            const slotIndex = Math.floor(index / barRects.length);
            const fraction = (slotIndex + .5) / barGroups[barIndex].length;
            const bar = barRects[barIndex];
            const { rect } = source;
            const flight = createFlightLetter(source, true);
            const x = bar.left + bar.width * fraction - rect.left - rect.width / 2;
            const y = bar.top + bar.height / 2 - rect.top - rect.height / 2;
            const animation = flight.animate(
                [
                    { transform: `translate(${x}px, ${y}px) scale(.05)`, opacity: 0 },
                    { transform: "translate(0, 0) scale(1)", opacity: 1 }
                ],
                {
                    duration: 520,
                    delay: (sources.length - 1 - index) * 3,
                    easing: "cubic-bezier(.22, 1, .36, 1)",
                    fill: "both"
                }
            );
            flyingAnimations.push(animation);
            animation.onfinish = () => {
                flight.remove();
                remainingAnimations -= 1;
                if (remainingAnimations === 0) {
                    window.clearTimeout(flightTimer);
                    menu.classList.remove("is-expanding");
                    flyingLetters = [];
                    flyingAnimations = [];
                }
            };
        });

        flightTimer = window.setTimeout(() => {
            menu.classList.remove("is-expanding");
            flyingLetters = [];
            flyingAnimations = [];
        }, 1000);
    };

    const setCollapsed = (shouldCollapse) => {
        const isCollapsed = menu.classList.contains("is-collapsed");
        if (isCollapsed === shouldCollapse) {
            if (shouldCollapse) {
                setMenuOpen(false);
                if (menuLinks.contains(document.activeElement)) {
                    toggle.focus({ preventScroll: true });
                }
            }
            return;
        }

        clearLetterFlight();
        const firstLink = links[0];
        const focusWasInMenu = menuLinks.contains(document.activeElement);
        const barRects = shouldCollapse
            ? []
            : Array.from(toggle.querySelectorAll("span"), getDocumentRect);
        const letterSources = shouldCollapse
            ? letters.map((letter) => ({
                letter,
                rect: letter.getBoundingClientRect(),
                style: window.getComputedStyle(letter)
            }))
            : [];

        menu.classList.toggle("is-collapsed", shouldCollapse);
        setMenuOpen(false);

        if (shouldCollapse) {
            flyLettersToHamburger(letterSources);
        } else {
            flyLettersFromHamburger(barRects);
        }

        if (shouldCollapse && focusWasInMenu) {
            toggle.focus({ preventScroll: true });
        } else if (!shouldCollapse && document.activeElement === toggle) {
            firstLink.focus({ preventScroll: true });
        }
    };

    menuLinks.addEventListener("click", (event) => {
        const link = event.target.closest("a");
        if (!link) {
            return;
        }

        links.forEach((item) => item.removeAttribute("aria-current"));
        link.setAttribute("aria-current", "page");
        setMenuOpen(false);
        if (link.hash === "#about") {
            if (hasPassedWebProjectsHeading()) {
                setCollapsed(false);
            }
        } else {
            setCollapsed(true);
        }
    });

    toggle.addEventListener("click", () => {
        setMenuOpen(!menu.classList.contains("is-open"));
    });

    document.addEventListener("click", (event) => {
        if (menu.classList.contains("is-open") && !menu.contains(event.target)) {
            setMenuOpen(false);
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && menu.classList.contains("is-open")) {
            setMenuOpen(false);
            toggle.focus();
        }
    });

    let scrollFrame = 0;
    let lastScrollY = window.scrollY;
    let lastScrollDirection = 0;

    window.addEventListener("scroll", () => {
        if (scrollFrame) {
            return;
        }

        scrollFrame = window.requestAnimationFrame(() => {
            scrollFrame = 0;
            const currentScrollY = window.scrollY;
            if (currentScrollY < lastScrollY) {
                lastScrollDirection = -1;
            } else if (currentScrollY > lastScrollY) {
                lastScrollDirection = 1;
            }
            lastScrollY = currentScrollY;

            if (lastScrollDirection > 0 && currentScrollY > collapseThreshold) {
                setCollapsed(true);
                setMenuOpen(false);
            } else if (menu.classList.contains("is-collapsed")) {
                setMenuOpen(false);
                if (lastScrollDirection < 0 && hasPassedWebProjectsHeading()) {
                    setCollapsed(false);
                }
            }
        });
    }, { passive: true });

    setCollapsed(window.scrollY > collapseThreshold);
}
