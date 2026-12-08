const scenes = Array.from(document.querySelectorAll(".landing-screen__scene"));

if (scenes.length > 1) {
    let activeIndex = 0;
    let timer;

    const showNextScene = () => {
        const nextIndex = (activeIndex + 1) % scenes.length;
        const nextScene = scenes[nextIndex];

        const activateScene = () => {
            scenes[activeIndex].classList.remove("is-active");
            nextScene.classList.add("is-active");
            activeIndex = nextIndex;
        };

        if (nextScene.dataset.src && !nextScene.getAttribute("src")) {
            nextScene.addEventListener("load", activateScene, { once: true });
            nextScene.addEventListener("error", () => {
                console.error("Unable to load slideshow image:", nextScene.dataset.src);
            }, { once: true });
            nextScene.src = nextScene.dataset.src;
        } else {
            activateScene();
        }
    };

    const startSlideshow = () => {
        if (!timer) {
            timer = window.setInterval(showNextScene, 7000);
        }
    };

    const stopSlideshow = () => {
        window.clearInterval(timer);
        timer = undefined;
    };

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            stopSlideshow();
        } else {
            startSlideshow();
        }
    });

    startSlideshow();
}
