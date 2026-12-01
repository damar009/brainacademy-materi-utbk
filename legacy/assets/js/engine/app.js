const APP = {

    config: null,

    manifest: {},

    currentPage: null,

    previousPage: null,

    history: [],

    cache: {

        html: {},

        css: {},

        js: {},

        manifest: {}

    }

};

document.addEventListener(

    "DOMContentLoaded",

    init

);

async function init() {

    try {

        APP.config =

            await Loader.loadJSON(

                "assets/data/pages.json"

            );

        Router.start();

    }

    catch (error) {

        console.error(error);

    }

}