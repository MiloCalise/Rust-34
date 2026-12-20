fn main() {
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-changed=icons/icon.png");

    // Link Apple's clang runtime on macOS targets only (not iOS cross-compilation)
    // so static ort-sys (CoreML) resolves ___isPlatformVersionAtLeast
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        if let Ok(output) = std::process::Command::new("clang")
            .args(["--print-resource-dir"])
            .output()
        {
            if output.status.success() {
                let resource_dir = String::from_utf8_lossy(&output.stdout).trim().to_string();
                println!("cargo:rustc-link-search={resource_dir}/lib/darwin");
                println!("cargo:rustc-link-lib=clang_rt.osx");
            }
        }
    }

    tauri_build::build()
}
