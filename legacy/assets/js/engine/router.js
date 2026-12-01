const Router = {

    async start() {

        Router.open(

            APP.config.app.startPage

        );

    },

    async open(pageId) {

        APP.currentPage = pageId;

        APP.history.push(pageId);

        await Loader.render(pageId);

    },

    reload() {

        Router.open(

            APP.currentPage

        );

    },

    home() {

        Router.open(

            APP.config.app.startPage

        );

    }

};