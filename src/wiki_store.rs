//! The wiki: a tree of categories, each with its pages, each page with its comments. A child
//! of `store`, so it writes through the same connection and transactions.

use rusqlite::{OptionalExtension, Row, params};
use serde::Serialize;

use super::{Error, NOW, Result, Store, WIKI_STATUSES, clean_priority, clean_tags, clean_title, squash};

#[derive(Debug, Clone, Serialize)]
pub struct WikiCategory {
    pub id: i64,
    pub parent_id: Option<i64>,
    pub name: String,
    pub position: f64,
    /// Its own pages, not those of its subcategories.
    pub pages: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct WikiPage {
    pub id: i64,
    pub category_id: i64,
    pub title: String,
    /// Left empty in lists, which only show the title.
    pub description: String,
    pub tags: Vec<String>,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub priority: Option<i64>,
    pub created_at: String,
    pub updated_at: String,
    pub comments: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct WikiComment {
    pub id: i64,
    pub page_id: i64,
    pub author: String,
    pub body: String,
    pub created_at: String,
}

/// What an edit changes; `None` leaves it. A priority of "" clears it.
#[derive(Debug, Default)]
pub struct WikiPagePatch {
    pub title: Option<String>,
    pub description: Option<String>,
    pub tags: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub category_id: Option<i64>,
}

const CATEGORY_SELECT: &str = "SELECT c.id, c.parent_id, c.name, c.position,
        (SELECT count(*) FROM wiki_pages p WHERE p.category_id = c.id)
    FROM wiki_categories c";

const PAGE_SELECT: &str = "SELECT p.id, p.category_id, p.title, p.description, p.tags, p.status, p.priority,
        p.created_at, p.updated_at, (SELECT count(*) FROM wiki_comments m WHERE m.page_id = p.id)
    FROM wiki_pages p";

fn category_row(r: &Row) -> rusqlite::Result<WikiCategory> {
    Ok(WikiCategory { id: r.get(0)?, parent_id: r.get(1)?, name: r.get(2)?, position: r.get(3)?, pages: r.get(4)? })
}

fn page_row(r: &Row) -> rusqlite::Result<WikiPage> {
    Ok(WikiPage {
        id: r.get(0)?,
        category_id: r.get(1)?,
        title: r.get(2)?,
        description: r.get(3)?,
        tags: r.get::<_, String>(4)?.split(',').filter(|t| !t.is_empty()).map(String::from).collect(),
        status: r.get(5)?,
        priority: r.get(6)?,
        created_at: r.get(7)?,
        updated_at: r.get(8)?,
        comments: r.get(9)?,
    })
}

fn comment_row(r: &Row) -> rusqlite::Result<WikiComment> {
    Ok(WikiComment { id: r.get(0)?, page_id: r.get(1)?, author: r.get(2)?, body: r.get(3)?, created_at: r.get(4)? })
}

fn clean_name(name: &str) -> Result<String> {
    let name = squash(name);
    match name.chars().count() {
        0 => Err(Error::Invalid("the category name is empty".into())),
        n if n > 100 => Err(Error::Invalid("a category name is 100 characters at most".into())),
        _ => Ok(name),
    }
}

fn check_wiki_status(status: &str) -> Result<()> {
    if WIKI_STATUSES.contains(&status) {
        Ok(())
    } else {
        Err(Error::Invalid(format!("unknown wiki status {status:?}; use one of: {}", WIKI_STATUSES.join(", "))))
    }
}

impl Store {
    /// Every category, siblings in their order; the board builds the tree from `parent_id`.
    pub fn list_wiki_categories(&self) -> Result<Vec<WikiCategory>> {
        let mut stmt = self.conn.prepare(&format!("{CATEGORY_SELECT} ORDER BY c.position, c.id"))?;
        Ok(stmt.query_map([], category_row)?.collect::<rusqlite::Result<_>>()?)
    }

    pub fn get_wiki_category(&self, id: i64) -> Result<WikiCategory> {
        self.conn
            .query_row(&format!("{CATEGORY_SELECT} WHERE c.id = ?1"), [id], category_row)
            .optional()?
            .ok_or_else(|| Error::NotFound(format!("no wiki category {id}")))
    }

    /// Last among its siblings.
    pub fn create_wiki_category(&self, name: &str, parent_id: Option<i64>) -> Result<WikiCategory> {
        let name = clean_name(name)?;
        if let Some(parent) = parent_id {
            self.get_wiki_category(parent)?;
        }
        let id = self.write(|c| {
            let last: Option<f64> = c.query_row(
                "SELECT max(position) FROM wiki_categories WHERE parent_id IS ?1",
                [parent_id],
                |r| r.get(0),
            )?;
            c.execute(
                "INSERT INTO wiki_categories (parent_id, name, position) VALUES (?1, ?2, ?3)",
                params![parent_id, name, last.map_or(1.0, |p| p.floor() + 1.0)],
            )?;
            Ok(c.last_insert_rowid())
        })?;
        self.get_wiki_category(id)
    }

    pub fn rename_wiki_category(&self, id: i64, name: &str) -> Result<WikiCategory> {
        let name = clean_name(name)?;
        self.get_wiki_category(id)?;
        self.conn.execute("UPDATE wiki_categories SET name = ?1 WHERE id = ?2", params![name, id])?;
        self.get_wiki_category(id)
    }

    /// Into `parent_id` (None for the top), before its sibling `before`, or last.
    pub fn move_wiki_category(&self, id: i64, parent_id: Option<i64>, before: Option<i64>) -> Result<WikiCategory> {
        self.get_wiki_category(id)?;
        self.write(|c| {
            if let Some(parent) = parent_id {
                // The parent may not be the category itself or one inside it.
                let inside: bool = c.query_row(
                    "WITH RECURSIVE below(id) AS (
                         SELECT ?1 UNION SELECT w.id FROM wiki_categories w JOIN below ON w.parent_id = below.id
                     ) SELECT EXISTS (SELECT 1 FROM below WHERE id = ?2)",
                    [id, parent],
                    |r| r.get(0),
                )?;
                if inside {
                    return Err(Error::Invalid("a category can't go inside itself".into()));
                }
                self.get_wiki_category(parent)?;
            }
            let siblings: Vec<i64> = c
                .prepare("SELECT id FROM wiki_categories WHERE parent_id IS ?1 AND id <> ?2 ORDER BY position, id")?
                .query_map(params![parent_id, id], |r| r.get(0))?
                .collect::<rusqlite::Result<_>>()?;
            let at = before.and_then(|b| siblings.iter().position(|s| *s == b)).unwrap_or(siblings.len());
            let mut order = siblings;
            order.insert(at, id);
            c.execute("UPDATE wiki_categories SET parent_id = ?1 WHERE id = ?2", params![parent_id, id])?;
            let mut update = c.prepare("UPDATE wiki_categories SET position = ?1 WHERE id = ?2")?;
            for (i, sibling) in order.iter().enumerate() {
                update.execute(params![(i + 1) as f64, sibling])?;
            }
            Ok(())
        })?;
        self.get_wiki_category(id)
    }

    /// With its subcategories, their pages and the pages' comments.
    pub fn delete_wiki_category(&self, id: i64) -> Result<WikiCategory> {
        let category = self.get_wiki_category(id)?;
        self.conn.execute("DELETE FROM wiki_categories WHERE id = ?1", [id])?;
        Ok(category)
    }

    /// The pages of a category, or with `nested` of its subcategories too; without a category,
    /// every page. Newest first; the text is left out.
    pub fn list_wiki_pages(&self, category_id: Option<i64>, nested: bool) -> Result<Vec<WikiPage>> {
        let sql = match (category_id, nested) {
            (None, _) => format!("{PAGE_SELECT} WHERE ?1 IS NULL"),
            (Some(_), false) => format!("{PAGE_SELECT} WHERE p.category_id = ?1"),
            (Some(_), true) => format!(
                "WITH RECURSIVE below(id) AS (
                     SELECT ?1 UNION SELECT w.id FROM wiki_categories w JOIN below ON w.parent_id = below.id
                 ) {PAGE_SELECT} WHERE p.category_id IN (SELECT id FROM below)"
            ),
        };
        let mut stmt = self.conn.prepare(&format!("{sql} ORDER BY p.updated_at DESC, p.id DESC"))?;
        let rows = stmt.query_map([category_id], |r| {
            let mut page = page_row(r)?;
            page.description = String::new();
            Ok(page)
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn get_wiki_page(&self, id: i64) -> Result<WikiPage> {
        self.conn
            .query_row(&format!("{PAGE_SELECT} WHERE p.id = ?1"), [id], page_row)
            .optional()?
            .ok_or_else(|| Error::NotFound(format!("no wiki page {id}")))
    }

    pub fn create_wiki_page(&self, category_id: i64, title: &str, patch: WikiPagePatch) -> Result<WikiPage> {
        let title = clean_title(title)?;
        self.get_wiki_category(category_id)?;
        let status = patch.status.as_deref().unwrap_or(WIKI_STATUSES[0]);
        check_wiki_status(status)?;
        let tags = clean_tags(patch.tags.as_deref().unwrap_or("")).join(",");
        let priority = patch.priority.as_deref().map(clean_priority).transpose()?.flatten();
        let description = patch.description.as_deref().unwrap_or("").trim();
        self.conn.execute(
            "INSERT INTO wiki_pages (category_id, title, description, tags, status, priority)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![category_id, title, description, tags, status, priority],
        )?;
        self.get_wiki_page(self.conn.last_insert_rowid())
    }

    /// Only a change makes the page newer.
    pub fn update_wiki_page(&self, id: i64, patch: WikiPagePatch) -> Result<WikiPage> {
        let title = patch.title.as_deref().map(clean_title).transpose()?;
        if let Some(status) = &patch.status {
            check_wiki_status(status)?;
        }
        if let Some(category) = patch.category_id {
            self.get_wiki_category(category)?;
        }
        let tags = patch.tags.as_deref().map(|t| clean_tags(t).join(","));
        let priority = patch.priority.as_deref().map(clean_priority).transpose()?;
        let description = patch.description.as_deref().map(str::trim);
        self.get_wiki_page(id)?;
        self.conn.execute(
            &format!(
                "UPDATE wiki_pages SET title = coalesce(?1, title), description = coalesce(?2, description),
                   tags = coalesce(?3, tags), status = coalesce(?4, status), priority = iif(?5, ?6, priority),
                   category_id = coalesce(?7, category_id), updated_at = {NOW}
                 WHERE id = ?8 AND (coalesce(?1, title), coalesce(?2, description), coalesce(?3, tags),
                   coalesce(?4, status), iif(?5, ?6, priority), coalesce(?7, category_id))
                   IS NOT (title, description, tags, status, priority, category_id)"
            ),
            params![
                title,
                description,
                tags,
                patch.status,
                priority.is_some(),
                priority.flatten(),
                patch.category_id,
                id
            ],
        )?;
        self.get_wiki_page(id)
    }

    pub fn delete_wiki_page(&self, id: i64) -> Result<WikiPage> {
        let page = self.get_wiki_page(id)?;
        self.conn.execute("DELETE FROM wiki_pages WHERE id = ?1", [id])?;
        Ok(page)
    }

    pub fn list_wiki_comments(&self, page_id: i64) -> Result<Vec<WikiComment>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, page_id, author, body, created_at FROM wiki_comments WHERE page_id = ?1 ORDER BY id",
        )?;
        Ok(stmt.query_map([page_id], comment_row)?.collect::<rusqlite::Result<_>>()?)
    }

    pub fn add_wiki_comment(&self, page_id: i64, author: &str, body: &str) -> Result<WikiComment> {
        let body = body.trim();
        if body.is_empty() {
            return Err(Error::Invalid("comment body is empty".into()));
        }
        self.get_wiki_page(page_id)?;
        self.conn.execute(
            "INSERT INTO wiki_comments (page_id, author, body) VALUES (?1, ?2, ?3)",
            params![page_id, author, body],
        )?;
        let id = self.conn.last_insert_rowid();
        Ok(self.conn.query_row(
            "SELECT id, page_id, author, body, created_at FROM wiki_comments WHERE id = ?1",
            [id],
            comment_row,
        )?)
    }

    pub fn delete_wiki_comment(&self, id: i64) -> Result<()> {
        if self.conn.execute("DELETE FROM wiki_comments WHERE id = ?1", [id])? == 0 {
            return Err(Error::NotFound(format!("no wiki comment {id}")));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (tempfile::TempDir, Store) {
        let dir = tempfile::tempdir().unwrap();
        let s = Store::open(&dir.path().join("kanzo.db"), None).unwrap();
        s.migrate().unwrap();
        (dir, s)
    }

    #[test]
    fn categories_nest_and_move() {
        let (_dir, s) = store();
        let dev = s.create_wiki_category("Dev guide", None).unwrap();
        let deploy = s.create_wiki_category("Deploy", Some(dev.id)).unwrap();
        let staging = s.create_wiki_category("Staging", Some(deploy.id)).unwrap();
        assert_eq!(staging.parent_id, Some(deploy.id));
        // Not into itself, nor into one of its own.
        assert!(s.move_wiki_category(dev.id, Some(staging.id), None).is_err());
        let moved = s.move_wiki_category(staging.id, None, Some(dev.id)).unwrap();
        assert_eq!(moved.parent_id, None);
        let top: Vec<_> = s.list_wiki_categories().unwrap().into_iter().filter(|c| c.parent_id.is_none()).collect();
        assert_eq!(top.iter().map(|c| c.id).collect::<Vec<_>>(), [staging.id, dev.id]);
        assert!(s.create_wiki_category("  ", None).is_err());
    }

    #[test]
    fn pages_list_change_and_go_with_their_category() {
        let (_dir, s) = store();
        let dev = s.create_wiki_category("Dev", None).unwrap();
        let sub = s.create_wiki_category("Sub", Some(dev.id)).unwrap();
        let page = s
            .create_wiki_page(
                dev.id,
                "Branch names",
                WikiPagePatch { tags: Some("Git, git".into()), priority: Some("P1".into()), ..Default::default() },
            )
            .unwrap();
        assert_eq!((page.status.as_str(), page.priority, page.tags.clone()), ("draft", Some(1), vec!["git".to_string()]));
        s.create_wiki_page(sub.id, "Inside", WikiPagePatch::default()).unwrap();
        assert_eq!(s.list_wiki_pages(Some(dev.id), false).unwrap().len(), 1);
        assert_eq!(s.list_wiki_pages(Some(dev.id), true).unwrap().len(), 2);
        assert_eq!(s.list_wiki_pages(None, false).unwrap().len(), 2);

        let page = s
            .update_wiki_page(
                page.id,
                WikiPagePatch {
                    status: Some("published".into()),
                    priority: Some("".into()),
                    description: Some("  # Hi  ".into()),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!((page.status.as_str(), page.priority, page.description.as_str()), ("published", None, "# Hi"));
        assert!(s.update_wiki_page(page.id, WikiPagePatch { status: Some("todo".into()), ..Default::default() }).is_err());

        s.add_wiki_comment(page.id, "me", "Looks good").unwrap();
        assert!(s.add_wiki_comment(page.id, "me", " ").is_err());
        assert_eq!(s.get_wiki_page(page.id).unwrap().comments, 1);

        s.delete_wiki_category(dev.id).unwrap();
        assert!(s.list_wiki_categories().unwrap().is_empty());
        assert!(s.list_wiki_pages(None, false).unwrap().is_empty());
    }
}
