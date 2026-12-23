//! Tauri commands exposed to the frontend. Each submodule owns one capability area.
//! Every command must also be listed in `build.rs` and granted in a capability.

pub mod app;
pub mod body;
pub mod data;
pub mod db;
pub mod exercises;
pub mod insights;
pub mod nutrition;
pub mod plan;
pub mod profile;
pub mod routines;
pub mod steps;
pub mod workouts;
