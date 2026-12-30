/** Runs before the first paint (see layout): only in the installed app, and only when it has just been opened. */
export const SPLASH_SCRIPT = `try{if(window.Capacitor&&window.Capacitor.isNativePlatform()&&!sessionStorage.getItem("splashed"))document.documentElement.classList.add("splashing")}catch(e){}`;
