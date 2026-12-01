async render(pageId){

    const manifest =
        await Loader.loadJSON(
            `pages/${pageId}/manifest.json`
        );

    APP.manifest = manifest;

    const layout =
        await Loader.loadHTML(
            `layouts/${manifest.layout}.html`
        );

    const content =
        await Loader.loadHTML(
            `pages/${pageId}/content.html`
        );

    let html = layout;

    html = html.replace(

        "{{content}}",

        content

    );

    if (html.includes("{{header}}")) {

        html = html.replace(

            "{{header}}",

            await Loader.loadComponent("header")

        );

    }

    if (html.includes("{{footer}}")) {

        html = html.replace(

            "{{footer}}",

            await Loader.loadComponent("footer")

        );

    }

    if (html.includes("{{navigation}}")) {

        html = html.replace(

            "{{navigation}}",

            await Loader.loadComponent("navigation")

        );

    }

    document.getElementById("app").innerHTML = html;

    Loader.loadCSS(pageId);

    Loader.loadScript(pageId);

    Events.bind();

    Loader.afterRender();

}

afterRender(){

    const title =

        document.querySelector(

            ".header-title"

        );

    if(title){

        title.textContent =

            APP.manifest.title;

    }

}