# Weekly Menu Planner

A small browser-based recipe planner. It loads a public CSV export from Google Sheets and suggests seven different recipes with a varied mix of their assigned labels. It uses plain HTML, CSS, and JavaScript—no account, backend, or API key is needed.

## Run it

You can try the included sample recipes immediately. To run locally, serve this folder over HTTP rather than opening the HTML file directly:

```bash
python -m http.server 8000
```

Then visit <http://localhost:8000>.

## Connect an editable Google Sheet

1. Keep a header row and one recipe per row. The recipe tab should include a recipe-name column and a labels column, for example:

   ```csv
   title,labels,type,difficulty,time,notes,ingredients,link
   Tomato Soup,"warm, vegetarian, comfort",Lunch,Easy,20,Cozy and easy,"tomatoes, stock, cream",https://example.com/tomato-soup
   Fruit Salad,"cold, fast, light",Breakfast,Easy,10,Refreshing,"apple, grapes, berries",https://example.com/fruit-salad
   ```

2. In Google Sheets choose **File → Share → Publish to web**. Select the recipe tab and **Comma-separated values (.csv)**, then publish.
3. Copy the published CSV link into the app and choose **Load sheet**. Use the published CSV URL—not the edit URL or ordinary share link. Anyone with the published link can read the published data.
4. When users add recipes, add a new row under the same headers. Load the sheet again in the app to fetch the latest data.

The sheet needs at least seven named recipes for a full week. The planner understands common heading names such as `title`, `recipe`, `name`, or `menu`; `labels`, `label`, `tags`, or `tag`; and optional `type`, `difficulty`, `time`, `notes`, `ingredients`, and `link`. Enable **Zutaten anzeigen** to show the ingredients, or **Link zum Rezept anzeigen** to show a clickable **Rezept öffnen** link in each card. Links are opened in a new tab; only HTTP(S) links are accepted.

## How suggestions are balanced

The planner selects seven unique recipes. It uses a simple randomized, greedy approach that favors labels used less often in the current week, then shows the resulting label counts. Generate again to get a different combination. It is a helpful heuristic rather than a strict nutrition or dietary recommendation.

## Files

- `index.html` — page structure
- `style.css` — layout and styling
- `script.js` — CSV loading, parsing, and menu selection
- `sample-recipes.csv` — example data file
