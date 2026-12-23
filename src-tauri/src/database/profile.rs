//! Height, sex, date of birth and activity. The estimates made from them are in `src/lib/energy.ts`.

use rusqlite::{Connection, params};

use super::plan::check_date;
use crate::error::{AppError, AppResult};
use crate::models::{Activity, Profile, Sex};

pub fn get(conn: &Connection) -> AppResult<Profile> {
    Ok(conn.query_row(
        "SELECT height_cm, sex, born_on, activity, aim FROM profile",
        [],
        |r| {
            Ok(Profile {
                height_cm: r.get(0)?,
                sex: r.get(1)?,
                born_on: r.get(2)?,
                activity: r.get(3)?,
                aim: r.get(4)?,
            })
        },
    )?)
}

pub fn set(conn: &Connection, profile: &Profile) -> AppResult<()> {
    if profile
        .height_cm
        .is_some_and(|h| !(50.0..=280.0).contains(&h))
    {
        return Err(AppError::Rejected(
            "Height must be from 50 to 280 cm.".into(),
        ));
    }
    if let Some(day) = &profile.born_on {
        check_date(conn, day)?;
    }
    conn.execute(
        "UPDATE profile SET height_cm = ?1, sex = ?2, born_on = ?3, activity = ?4, aim = ?5",
        params![
            profile.height_cm,
            profile.sex.map(Sex::as_str),
            profile.born_on,
            profile.activity.map(Activity::as_str),
            profile.aim.as_str()
        ],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, rejected};
    use crate::models::Aim;

    #[test]
    fn profile_is_saved_and_checked() {
        let conn = db();
        assert_eq!(get(&conn).unwrap(), Profile::default());
        let profile = Profile {
            height_cm: Some(172.5),
            sex: Some(Sex::Female),
            born_on: Some("1990-02-28".into()),
            activity: Some(Activity::VeryActive),
            aim: Aim::Lose,
        };
        set(&conn, &profile).unwrap();
        assert_eq!(get(&conn).unwrap(), profile);
        for height in [49.0, 281.0, f64::NAN] {
            rejected(set(
                &conn,
                &Profile {
                    height_cm: Some(height),
                    ..profile.clone()
                },
            ));
        }
        assert!(
            set(
                &conn,
                &Profile {
                    born_on: Some("1990-02-30".into()),
                    ..profile.clone()
                }
            )
            .is_err()
        );
        assert_eq!(get(&conn).unwrap(), profile);
    }
}
