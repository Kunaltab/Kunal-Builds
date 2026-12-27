# Kunal Prajapati — Portfolio

Live site: [kunalxyz.vercel.app](https://kunalxyz.vercel.app/)

Personal portfolio website built to showcase my data analytics work, dashboards, and technical projects. Designed with a custom Neo-Brutalist interface, light/dark themes, and interactive visual elements.

---

## Featured Analytics Projects

A selection of data projects featured on the site:

| Project | Focus | Stack |
| :--- | :--- | :--- |
| **PulseDesk Analytics** | Product metrics, growth signals, and user retention tracking | Power BI, SQL |
| **Sales Insight Engine** | Revenue breakdown, customer segmentation, and trend analysis | Python, Pandas |
| **Student Performance Study** | Exploratory analysis on academic patterns and performance drivers | Python, EDA, Statistics |
| **SQL Reporting Pack** | Reusable reporting queries, window functions, and aggregations | PostgreSQL, MySQL |

---

## Stack & Tools

### Analytics & Data
- **Languages & Libraries:** Python (Pandas, NumPy, Matplotlib, Seaborn), SQL
- **Databases:** PostgreSQL, MySQL
- **BI & Spreadsheets:** Power BI, Tableau, Microsoft Excel, Google Sheets
- **Workflow:** Jupyter Notebooks, Git / GitHub

### Portfolio Website
- **Markup & Styling:** Semantic HTML5, CSS3 (custom CSS variables, responsive layout)
- **Scripting:** Vanilla JavaScript (Canvas API for hero grid, theme persistence, UI interactions)

---

## Repository Structure

```text
my_portfolio/
├── index.html        # Site markup and content sections
├── styles.css        # Stylesheet, theme variables, and responsive rules
├── script.js        # Canvas animation, theme toggle, and UI interactions
├── profile.jpg       # Profile image asset
├── requirements.txt  # Optional dev dependencies (livereload)
└── README.md
```

---

## Running Locally

Clone the repository and serve it using any local static file server:

```bash
# Clone the repository
git clone https://github.com/Kunaltab/portfolio.git
cd portfolio

# Start a local server (using Python)
python3 -m http.server 8000
```

Then visit `http://localhost:8000` in your browser.

---

## Contact

- **LinkedIn:** [linkedin.com/in/kunaal17](https://www.linkedin.com/in/kunaal17)
- **GitHub:** [@Kunaltab](https://github.com/Kunaltab)
- **Email:** [kunalprajapati.works@outlook.com](mailto:kunalprajapati.works@outlook.com)

## Portfolio dashboard

Open `admin.html` through your website or the **Admin login** link below the footer.
For local development, run `python3 -m http.server 8932 --bind 127.0.0.1` and
visit http://127.0.0.1:8932/admin.html. Local previews use the configured Firebase
project too. **Publish** writes to that project's public content.

### Before launching

1. In Firebase Authentication, enable Email/Password and check that your admin
   user's UID matches `adminUid` in `firebase-config.js` and the UID in
   `firestore.rules`. Manage passwords through Firebase Authentication.
2. Check the default Firestore database. Publish the access rules in
   `firestore.rules` for the regions collection, preserving any unrelated rules.
   Anyone can read portfolio content. Only the configured UID should have write access.
3. Deploy the static HTML, CSS, JavaScript and image files together to your static host.
   There is no build step.

Select a section and edit its fields. Changes stay in this tab until you publish
all changed sections together or discard them. Duplicate a project or certificate
to add an entry. At least one card stays as a template. Images are compressed to
JPEG and stored with the section, up to 900 KB total per section. Use a hosted PDF
link for the resume. Avoid editing the same section in two tabs because the last
publish replaces that entire section.

The public page uses the bundled HTML if Firebase fails or takes over five seconds.
Published sections override their original HTML on subsequent successful loads.
