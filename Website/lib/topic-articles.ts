/**
 * Wikipedia titles for catalog labels whose plain title is another subject or a
 * disambiguation page. The labels shown to the user stay unchanged.
 *
 * Groups are branch labels from the topic path. The closest branch above the
 * topic wins, so the same word can mean something else in another category.
 * Check a title on Wikipedia before adding it.
 */
export const TOPIC_ARTICLES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "Computer Science": {
    "3D Graphics": "3D computer graphics", "Access Logs": "Logging (computing)", "Accessibility APIs": "Computer accessibility",
    "Accessibility Attributes": "WAI-ARIA", "Actors": "Actor model", "Agent Evaluation": "AI agent", "Agent Planning": "AI agent",
    "Agent Safety": "AI safety", "Agent Workflows": "AI agent", "Agent-Controlled Workflows": "AI agent", "AI Agents": "AI agent",
    "Alerting": "Alert messaging", "Animations": "CSS animations", "App Sandboxing": "Sandbox (computer security)",
    "AppKit Interoperability": "AppKit", "ARM": "ARM architecture family", "Arrays": "Array (data structure)", "Assembly": "Assembly language",
    "Assertions": "Assertion (software development)", "Async Tasks": "Async/await", "AsyncSequence": "Swift (programming language)",
    "Atomics": "Linearizability", "Attention": "Attention (machine learning)", "Azure": "Microsoft Azure", "Azure App Service": "Microsoft Azure",
    "Azure Blob Storage": "Microsoft Azure", "Azure DevOps": "Azure DevOps Server", "Azure Functions": "Microsoft Azure",
    "Azure Monitor": "Microsoft Azure", "Azure SQL": "Microsoft Azure", "Background Jobs": "Background process",
    "Backpressure": "Flow control (data)", "Benchmarking": "Benchmark (computing)", "Big O": "Big O notation",
    "Borrowing": "Rust (programming language)", "Bottleneck Analysis": "Bottleneck (software)", "Boyer-Moore": "Boyer–Moore string-search algorithm",
    "Branches": "Branching (version control)", "Browser Automation": "Headless browser", "Browser Rendering": "Browser engine",
    "Browsers": "Web browser", "Build Artifacts": "Artifact (software development)", "Build Caching": "Build automation", "Build Pipelines": "CI/CD",
    "Bulkheads": "Bulkhead pattern", "Bundlers": "Module bundler", "Buses": "Bus (computing)", "C": "C (programming language)", "Cache": "CPU cache",
    "Caching Strategies": "Cache replacement policies", "Camera Calibration": "Camera resectioning", "Cargo": "Rust (programming language)",
    "Cascade": "CSS", "CDNs": "Content delivery network", "Channels": "Channel (programming)", "Chrome Extensions API": "Browser extension",
    "Chrome Tabs API": "Browser extension", "Chunking": "Retrieval-augmented generation", "Circuit Breakers": "Circuit breaker design pattern",
    "CISC": "Complex instruction set computer", "Citation Grounding": "Retrieval-augmented generation", "Classes": "Class (programming)",
    "Classification": "Statistical classification", "Client Components": "React (software)", "Closures": "Closure (computer programming)",
    "Cloud Monitoring": "Google Cloud Platform", "Cloud Run": "Google Cloud Platform", "Cloud SQL": "Google Cloud Platform",
    "CLR": "Common Language Runtime", "Clustering": "Cluster analysis", "Code Search": "Source-code editor", "Codex": "OpenAI Codex",
    "Collision Resolution": "Hash collision", "Columnar Data": "Data orientation", "Columnar Storage": "Data orientation",
    "Command-Line Tools": "Command-line interface", "Commits": "Commit (version control)",
    "Common Table Expressions": "Hierarchical and recursive queries in SQL", "Composition": "Object composition",
    "Computing Oddities": "History of computing", "Consistency": "Consistency model", "Constants": "Constant (computer programming)",
    "Constraints": "Relational database", "Container Queries": "CSS", "Container Registries": "Docker (software)",
    "Container Security": "Containerization (computing)", "Content Scripts": "Browser extension", "Context Managers": "Python (programming language)",
    "Context Windows": "Large language model", "Cookies": "HTTP cookie", "CPU Profiling": "Profiling (computer programming)",
    "Cross-Origin Requests": "Cross-origin resource sharing", "Cross-Validation": "Cross-validation (statistics)", "CSV": "Comma-separated values",
    "Custom Properties": "CSS", "Dashboards": "Dashboard (computing)", "Data Contracts": "Data governance",
    "Dataclasses": "Python (programming language)", "DataFrames": "Pandas (software)", "Datasets": "Data set",
    "Deadlocks": "Deadlock (computer science)", "Decorators": "Decorator pattern", "Dependency Security": "Supply chain attack",
    "Deployment Gates": "CI/CD", "Deployments": "Kubernetes", "Design Patterns": "Software design pattern", "Design Tokens": "Design system",
    "Disaster Recovery": "IT disaster recovery", "Docker": "Docker (software)", "Docker Images": "Docker (software)", "Document Export": "PDF",
    "Documentation": "Software documentation", "DOM": "Document Object Model", "DOM Inspection": "Web development tools", "Drivers": "Device driver",
    "Early Internet History": "History of the internet", "EC2": "Amazon Elastic Compute Cloud", "ECS": "Amazon Elastic Compute Cloud",
    "EKS": "Kubernetes", "Elasticity": "Elasticity (computing)", "ELT": "Extract, load, transform", "Embeddings": "Embedding (machine learning)",
    "Encapsulation": "Encapsulation (computer programming)", "Error Handling": "Exception handling (programming)", "ETL": "Extract, transform, load",
    "Evaluation and Grounding": "Large language model", "Event Streams": "Stream processing", "Exactly-Once Processing": "Message queue",
    "Excel Files": "Microsoft Excel", "Exceptions": "Exception handling (programming)", "Executors": "Thread pool",
    "Experiment Analysis": "A/B testing", "Experiment Tracking": "MLOps", "EXPLAIN": "Query plan", "Extension Permissions": "Browser extension",
    "Extension Service Workers": "Browser extension", "Famous Computer Scientists": "List of computer scientists",
    "Famous Software Bugs": "List of software bugs", "File System Save Dialogs": "File dialog", "File Uploads": "Upload",
    "Firewalls": "Firewall (computing)", "Fixtures": "Test fixture", "Fonts and Unicode": "Unicode font", "Foreign Keys": "Foreign key",
    "Forms": "HTML form", "fpdf2": "PDF", "Function Calling": "Large language model",
    "Function Composition": "Function composition (computer science)", "Functional Error Handling": "Result type",
    "Functions": "Function (computer programming)", "Garbage Collection": "Garbage collection (computer science)", "GCP": "Google Cloud Platform",
    "Gemini Embeddings": "Embedding (machine learning)", "Generators": "Generator (computer programming)", "Generics": "Generic programming",
    "GitHub Issues": "GitHub", "GitHub Pull Requests": "GitHub", "Go Modules": "Go (programming language)",
    "Google Agent Development Kit (ADK)": "AI agent", "Google Cloud IAM": "Google Cloud Platform", "Goroutines": "Go (programming language)",
    "GPU Computing": "General-purpose computing on graphics processing units", "Graceful Degradation": "Fault tolerance",
    "Hardware History": "History of computing hardware", "Hash-Based Search": "Hash table", "Hashing": "Cryptographic hash function",
    "Health Checks": "Heartbeat (computing)", "Heaps": "Heap (data structure)", "Helm": "Helm (package manager)", "Horizontal Scaling": "Scalability",
    "HTML Parsing": "HTML", "HTTP Servers": "Web server", "Human-in-the-Loop Agents": "Human-in-the-loop", "Hybrid Search": "Vector database",
    "IAM": "Identity and access management", "Image Embeddings": "Embedding (machine learning)", "Image Generation": "Text-to-image model",
    "Incident Response": "Computer security incident management", "Indexes": "Database index", "Ingress": "Kubernetes",
    "Inheritance": "Inheritance (object-oriented programming)", "Interfaces": "Interface (object-oriented programming)",
    "Internet Fundamentals": "Internet", "Interpreters": "Interpreter (computing)", "iOS Apps": "Mobile app",
    "Isolation Levels": "Isolation (database systems)", "JavaScript Event Loop": "Event loop", "Joins": "Join (SQL)",
    "Julia": "Julia (programming language)", "Kafka": "Apache Kafka", "Kernels": "Kernel (operating system)", "Keyboard Events": "Event (computing)",
    "Lambda": "AWS Lambda", "Language History": "History of programming languages", "Latency": "Latency (engineering)",
    "Lifetimes": "Object lifetime", "Linters": "Lint (software)", "Lisp": "Lisp (programming language)",
    "Load Balancing": "Load balancing (computing)", "Locks": "Lock (computer science)", "Logging": "Logging (computing)",
    "macOS Accessibility": "VoiceOver", "macOS Apps": "MacOS", "Make": "Make (software)", "Manual Memory": "Manual memory management",
    "Maven": "Apache Maven", "MCP Client Design": "Model Context Protocol", "MCP Resources": "Model Context Protocol",
    "MCP Servers": "Model Context Protocol", "MCP Tools": "Model Context Protocol", "Memory for Agents": "AI agent",
    "Memory Mapping": "Memory-mapped file", "Memory Profiling": "Profiling (computer programming)", "Merges": "Merge (version control)",
    "Metrics": "Observability (software)", "Migrations": "Schema migration", "Mocking": "Mock object",
    "Model Context Protocol (MCP)": "Model Context Protocol", "Model Evaluation": "Training, validation, and test data sets",
    "Model Explainability": "Explainable artificial intelligence", "Model Security": "Adversarial machine learning", "Model Serving": "MLOps",
    "Modules": "Modular programming", "Monads": "Monad (functional programming)", "Monitoring": "Application performance management",
    "Monoliths": "Monolithic application", "Mouse Events": "Event (computing)", "Multi-Agent Orchestration": "Multi-agent system",
    "Multi-Region Systems": "Replication (computing)", "NAT": "Network address translation", "Neural Networks": "Neural network (machine learning)",
    "Next.js App Router": "Next.js", "Node Worker Threads": "Node.js", "Normalization": "Database normalization", "Null Safety": "Void safety",
    "Object Lifecycles": "Object lifetime", "Objects": "Object (computer science)", "Observability": "Observability (software)",
    "OCR": "Optical character recognition", "Operating System History": "History of operating systems", "Operation Queues": "Grand Central Dispatch",
    "Optionals": "Option type", "Options Pages": "Browser extension", "Output Encoding": "Cross-site scripting",
    "Ownership": "Rust (programming language)", "Packages": "Modular programming", "Page Breaks": "Page break", "pandas": "Pandas (software)",
    "Parameters": "Parameter (computer programming)", "Parquet": "Apache Parquet", "Partitioning": "Partition (database)", "PDF Generation": "PDF",
    "PDF Text Layout": "PDF", "Permission Flows": "Application permissions", "Permissions": "File-system permissions", "PII": "Personal data",
    "pip": "Pip (package manager)", "Pipelining": "Instruction pipelining", "Pipes": "Pipeline (Unix)",
    "Planning": "Automated planning and scheduling", "Pods": "Kubernetes", "Poetry": "Pip (package manager)",
    "Pointers": "Pointer (computer programming)", "Polymorphism": "Polymorphism (computer science)", "Popup Pages": "Browser extension",
    "Preview Deployments": "CI/CD", "Prisma": "Prisma (ORM)", "Prisma Client": "Object–relational mapping",
    "Prisma Migrations": "Object–relational mapping", "Process Control": "Job control (Unix)", "Processes": "Process (computing)",
    "Profiling": "Profiling (computer programming)", "Programming Language History": "History of programming languages",
    "Promises": "Futures and promises", "Protocols": "Interface (object-oriented programming)", "Pub/Sub": "Google Cloud Platform",
    "Python Asyncio": "Async/await", "Python Packaging": "Python (programming language)", "Python Threading": "Python (programming language)",
    "Python Type Hints": "Python (programming language)", "Python Web Servers": "Web Server Gateway Interface",
    "Query Builders": "Object–relational mapping", "Query Planning": "Query plan", "Queues": "Queue (abstract data type)",
    "R": "R (programming language)", "RAG": "Retrieval-augmented generation", "RDS": "Amazon Relational Database Service",
    "React": "React (software)", "React Components": "React (software)", "React Hooks": "React (software)", "React State": "React (software)",
    "Read Replicas": "Replication (computing)", "Reasoning": "Automated reasoning", "Rebases": "Git", "Recursion": "Recursion (computer science)",
    "Redirection": "Redirection (computing)", "Registers": "Processor register", "Regression": "Regression analysis", "Release Pipelines": "CI/CD",
    "Rendering": "Rendering (computer graphics)", "Replication": "Replication (computing)", "Reporting": "Report generator", "ReportLab": "PDF",
    "Reproducible Bugs": "Software bug", "Request Validation": "Data validation", "Reranking": "Learning to rank",
    "Responsive Design": "Responsive web design", "Responsive Interfaces": "Responsive web design", "Retries": "Exponential backoff",
    "Retrieval": "Information retrieval", "Return Values": "Return statement", "Rollback Strategies": "Software deployment",
    "Rows and Columns": "Table (database)", "RPC": "Remote procedure call", "Rust": "Rust (programming language)", "S3": "Amazon S3",
    "Scaling": "Scalability", "Scheduling": "Scheduling (computing)", "Schema Design": "Database design", "Scope": "Scope (computer programming)",
    "ScreenCaptureKit": "MacOS", "Secrets Management": "Key management", "Secure Headers": "Content Security Policy",
    "Security Monitoring": "Security information and event management", "Seed Data": "Database", "SELECT Queries": "Select (SQL)", "Selectors": "CSS",
    "Semaphores": "Semaphore (programming)", "Server Components": "React (software)", "Service Workers": "Progressive web app",
    "Services": "Kubernetes", "Sessions": "Session (computer networking)", "Shell Processes": "Shell (computing)", "Signals": "Signal (IPC)",
    "SLOs and SLIs": "Service-level objective", "SNS": "Amazon Simple Notification Service", "Sockets": "Network socket", "Specificity": "CSS",
    "Spring": "Spring Framework", "SQL Optimization": "Query optimization", "SQL Server": "Microsoft SQL Server", "SQLAlchemy Core": "SQLAlchemy",
    "SQLAlchemy ORM": "SQLAlchemy", "SQS": "Amazon Simple Queue Service", "SSRF": "Server-side request forgery",
    "Stack and Heap": "Memory management", "Stacks": "Stack (abstract data type)", "Starvation": "Resource starvation",
    "Static Analysis": "Static program analysis", "STL": "Standard Template Library", "Storage": "Computer data storage",
    "Structured Outputs": "Large language model", "Swift": "Swift (programming language)", "Swift Concurrency": "Swift (programming language)",
    "Swift Value Types": "Value type and reference type", "Switching": "Network switch", "Tables": "Table (database)",
    "TCP": "Transmission Control Protocol", "Templates": "Template (C++)", "Terraform": "Terraform (software)", "Testing": "Software testing",
    "Text Embeddings": "Embedding (machine learning)", "Threads": "Thread (computing)", "TLS": "Transport Layer Security",
    "Tokenization": "Lexical analysis", "Tokens": "Large language model", "Tokio": "Tokio (software)", "Tool Calling": "AI agent",
    "Tool Use": "AI agent", "Tracing": "Tracing (software)", "Traits": "Trait (computer programming)", "Transactions": "Database transaction",
    "Transformers": "Transformer (deep learning)", "Translation": "Machine translation", "Tries": "Trie", "Triggers": "Database trigger",
    "tsconfig": "TypeScript", "Type Annotations": "TypeScript", "Type Narrowing": "Flow-sensitive typing", "Type-Safe APIs": "TypeScript",
    "TypeScript Compiler": "TypeScript", "TypeScript with Next.js": "Next.js", "TypeScript with React": "React (software)",
    "UDP": "User Datagram Protocol", "Ultralytics": "You Only Look Once", "Undersea Cables": "Submarine communications cable",
    "Universal Builds": "Universal binary", "uv": "Pip (package manager)", "Variables": "Variable (high-level programming language)",
    "Vector Search": "Vector database", "Vercel Deployments": "Vercel", "Vercel Domains": "Vercel", "Vercel Edge Functions": "Vercel",
    "Vercel Environment Variables": "Vercel", "Vercel Preview Deployments": "Vercel", "Vercel Serverless Functions": "Vercel",
    "Vertex AI": "Google Cloud Platform", "Vertical Scaling": "Scalability", "Video Generation": "Text-to-video model", "Views": "View (SQL)",
    "Virtual Environments": "Python (programming language)", "VPC": "Amazon Virtual Private Cloud", "Window Functions": "Window function (SQL)",
    "Workflow Files": "CI/CD", "YOLO": "You Only Look Once"
  },
  "Relational Database Concepts": {
    "Locks": "Record locking"
  },
  "Chemistry": {
    "Elements": "Chemical element", "Everyday Chemistry": "Chemistry", "Reactions": "Chemical reaction"
  },
  "Biology": {
    "Cells": "Cell (biology)", "Molds": "Mold", "Raptors": "Bird of prey", "Worms": "Worm"
  },
  "Technology": {
    "Batteries": "Electric battery"
  },
  "Physics": {
    "Relativity": "Theory of relativity"
  },
  "Solar System": {
    "Mercury": "Mercury (planet)"
  },
  "Mountains": {
    "Atlas": "Atlas Mountains", "Caucasus": "Caucasus Mountains"
  },
  "Rivers": {
    "Amazon": "Amazon River", "Congo": "Congo River", "Mississippi": "Mississippi River"
  },
  "Biomes": {
    "Alpine": "Alpine tundra", "Coral Reefs": "Coral reef", "Freshwater": "Freshwater ecosystem",
    "Mediterranean": "Mediterranean forests, woodlands, and scrub", "Polar": "Polar regions", "Tropical Seasonal Forest": "Seasonal tropical forest"
  },
  "Other Geography": {
    "Borders": "Border", "Islands": "Island", "Migration": "Human migration", "Population": "World population", "Seas": "Sea"
  },
  "United States": {
    "Civil War": "American Civil War", "Military History": "Military history of the United States", "Reconstruction": "Reconstruction era"
  },
  "World History": {
    "Everyday Life": "Social history", "Kingdoms": "Monarchy", "Lost Cities": "Lost city", "Migration": "Human migration"
  },
  "History": {
    "History of Warfare": "Military history", "Migration": "Human migration"
  },
  "Europe": {
    "Britain": "United Kingdom", "Enlightenment": "Age of Enlightenment", "French Civil Wars": "French Wars of Religion"
  },
  "Latin America": {
    "Maya": "Maya civilization", "Revolutions": "Spanish American wars of independence"
  },
  "South Asia": {
    "Independence Movement": "Indian independence movement", "Partition": "Partition of India"
  },
  "Movies": {
    "12 Years a Slave": "12 Years a Slave (film)", "13th": "13th (film)", "1917": "1917 (2019 film)",
    "20,000 Leagues Under the Sea": "20,000 Leagues Under the Sea (1954 film)", "2012": "2012 (film)", "21 Jump Street": "21 Jump Street (film)",
    "300": "300 (film)", "A Clockwork Orange": "A Clockwork Orange (film)", "A Time to Kill": "A Time to Kill (1996 film)",
    "About Time": "About Time (2013 film)", "Across the Universe": "Across the Universe (film)", "Akira": "Akira (1988 film)",
    "Aladdin (1992)": "Aladdin (1992 Disney film)", "Alien": "Alien (film)", "Aliens": "Aliens (film)",
    "All Quiet on the Western Front": "All Quiet on the Western Front (1930 film)", "All the President's Men": "All the President's Men (film)",
    "Amadeus": "Amadeus (film)", "Amy": "Amy (2015 film)", "An American in Paris": "An American in Paris (film)",
    "Anna Karenina": "Anna Karenina (2012 film)", "Annihilation": "Annihilation (film)", "Ant-Man": "Ant-Man (film)",
    "Apollo 11": "Apollo 11 (2019 film)", "Aquaman": "Aquaman (film)", "Argo": "Argo (2012 film)", "Armageddon": "Armageddon (1998 film)",
    "Arrival": "Arrival (film)", "At World's End": "Pirates of the Caribbean: At World's End", "Atonement": "Atonement (2007 film)",
    "Avatar": "Avatar (2009 film)", "Barbie": "Barbie (film)", "Batman": "Batman (1989 film)", "Batman (1966)": "Batman (1966 film)",
    "Batman & Robin": "Batman & Robin (film)", "Beauty and the Beast": "Beauty and the Beast (1991 film)",
    "Ben-Hur (1925)": "Ben-Hur: A Tale of the Christ (1925 film)", "Ben-Hur (1959)": "Ben-Hur (1959 film)", "Best in Show": "Best in Show (film)",
    "Birds of Prey": "Birds of Prey (2020 film)", "Black Adam": "Black Adam (film)", "Black Hawk Down": "Black Hawk Down (film)",
    "Black Panther": "Black Panther (film)", "Black Swan": "Black Swan (film)", "Black Widow": "Black Widow (2021 film)",
    "Blackhat": "Blackhat (film)", "Blue Beetle": "Blue Beetle (film)", "Bohemian Rhapsody": "Bohemian Rhapsody (film)",
    "Boom Town": "Boom Town (film)", "Boyhood": "Boyhood (2014 film)", "Breathless": "Breathless (1960 film)", "Bright Star": "Bright Star (film)",
    "Bumblebee": "Bumblebee (film)", "Call Me by Your Name": "Call Me by Your Name (film)", "Captain Marvel": "Captain Marvel (film)",
    "Carol": "Carol (film)", "Casablanca": "Casablanca (film)", "Casino Royale": "Casino Royale (2006 film)", "Cavalcade": "Cavalcade (1933 film)",
    "Chicago": "Chicago (2002 film)", "Children of Heaven": "Children of Heaven (1997 film)", "Chinatown": "Chinatown (1974 film)",
    "Cinderella": "Cinderella (1950 film)", "Cinderella (1950)": "Cinderella (1950 film)", "Cinderella (2015)": "Cinderella (2015 American film)",
    "City of God": "City of God (2002 film)", "Clash of the Titans": "Clash of the Titans (1981 film)", "Cleopatra (1963)": "Cleopatra (1963 film)",
    "Close-Up": "Close-Up (1990 film)", "Clue": "Clue (film)", "Colossal": "Colossal (film)", "Constantine": "Constantine (film)",
    "Coraline": "Coraline (film)", "Dangal": "Dangal (2016 film)", "Dark Phoenix": "Dark Phoenix (film)", "Dark Waters": "Dark Waters (2019 film)",
    "Dawn of the Dead": "Dawn of the Dead (1978 film)", "Dazed and Confused": "Dazed and Confused (film)",
    "Dead Man's Chest": "Pirates of the Caribbean: Dead Man's Chest", "Dead Men Tell No Tales": "Pirates of the Caribbean: Dead Men Tell No Tales",
    "Deadpool": "Deadpool (film)", "Deep Impact": "Deep Impact (film)", "Despicable Me": "Despicable Me (film)", "Devdas": "Devdas (2002 Hindi film)",
    "Diamonds Are Forever": "Diamonds Are Forever (film)", "Django": "Django (1966 film)", "Doctor Strange": "Doctor Strange (2016 film)",
    "Doctor Zhivago": "Doctor Zhivago (film)", "Dr. No": "Dr. No (film)", "Drive": "Drive (2011 film)", "Duel in the Sun": "Duel in the Sun (film)",
    "Dunkirk": "Dunkirk (2017 film)", "Earth": "Earth (2007 film)", "Earthquake": "Earthquake (1974 film)", "Easter Parade": "Easter Parade (film)",
    "Enchanted": "Enchanted (film)", "Enemy of the State": "Enemy of the State (film)", "Erin Brockovich": "Erin Brockovich (film)",
    "Eternals": "Eternals (film)", "Event Horizon": "Event Horizon (film)", "Ex Machina": "Ex Machina (film)", "F9": "F9 (film)",
    "Fantastic Beasts and Where to Find Them": "Fantastic Beasts and Where to Find Them (film)", "Fantastic Mr. Fox": "Fantastic Mr. Fox (film)",
    "Fargo": "Fargo (1996 film)", "Fast & Furious": "Fast & Furious (2009 film)", "Fiddler on the Roof": "Fiddler on the Roof (film)",
    "Fire of Love": "Fire of Love (2022 film)", "Flee": "Flee (film)", "For Heaven's Sake": "For Heaven's Sake (1926 film)",
    "For Whom the Bell Tolls": "For Whom the Bell Tolls (film)", "For Your Eyes Only": "For Your Eyes Only (film)",
    "Forever Amber": "Forever Amber (film)", "Frankenstein": "Frankenstein (1931 film)", "Friday the 13th": "Friday the 13th (1980 film)",
    "From Russia with Love": "From Russia with Love (film)", "Frozen": "Frozen (2013 film)", "Funny Girl": "Funny Girl (film)",
    "Gandhi": "Gandhi (film)", "Ghost": "Ghost (1990 film)", "Ghost in the Shell": "Ghost in the Shell (1995 film)",
    "Glass Onion": "Glass Onion: A Knives Out Mystery", "God's Own Country": "God's Own Country (2017 film)", "Goldfinger": "Goldfinger (film)",
    "Gone Girl": "Gone Girl (film)", "Gone with the Wind": "Gone with the Wind (film)", "Grease": "Grease (film)", "Greenland": "Greenland (film)",
    "Guardians of the Galaxy": "Guardians of the Galaxy (film)", "Halloween": "Halloween (1978 film)",
    "Harry Potter and the Chamber of Secrets": "Harry Potter and the Chamber of Secrets (film)",
    "Harry Potter and the Goblet of Fire": "Harry Potter and the Goblet of Fire (film)",
    "Harry Potter and the Half-Blood Prince": "Harry Potter and the Half-Blood Prince (film)",
    "Harry Potter and the Order of the Phoenix": "Harry Potter and the Order of the Phoenix (film)",
    "Harry Potter and the Philosopher's Stone": "Harry Potter and the Philosopher's Stone (film)",
    "Harry Potter and the Prisoner of Azkaban": "Harry Potter and the Prisoner of Azkaban (film)", "Hawaii": "Hawaii (1966 film)",
    "Heat": "Heat (1995 film)", "Hell or High Water": "Hell or High Water (film)", "Her": "Her (2013 film)", "Hercules": "Hercules (1997 film)",
    "Hereditary": "Hereditary (film)", "Hero": "Hero (2002 film)", "Hoosiers": "Hoosiers (film)", "Hostiles": "Hostiles (film)",
    "How the West Was Won": "How the West Was Won (film)", "Howl's Moving Castle": "Howl's Moving Castle (film)", "Icarus": "Icarus (2017 film)",
    "Immortals": "Immortals (2011 film)", "Independence Day": "Independence Day (1996 film)", "Into the Woods": "Into the Woods (film)",
    "Intolerance": "Intolerance (film)", "Ip Man": "Ip Man (film)", "Iron Man": "Iron Man (2008 film)", "Isle of Dogs": "Isle of Dogs (film)",
    "Jason and the Argonauts": "Jason and the Argonauts (film)", "Jaws": "Jaws (film)", "Jersey Boys": "Jersey Boys (film)", "JFK": "JFK (film)",
    "Joker": "Joker (2019 film)", "Justice League": "Justice League (film)", "King Kong": "King Kong (1933 film)",
    "King Solomon's Mines": "King Solomon's Mines (1950 film)", "L.A. Confidential": "L.A. Confidential (film)", "Lady Bird": "Lady Bird (film)",
    "Lawrence of Arabia": "Lawrence of Arabia (film)", "Les Misérables": "Les Misérables (2012 film)", "Lightyear": "Lightyear (film)",
    "Live and Let Die": "Live and Let Die (film)", "Logan": "Logan (film)", "Logan's Run": "Logan's Run (film)", "Looper": "Looper (film)",
    "Love Story": "Love Story (1970 film)", "Malcolm X": "Malcolm X (1992 film)", "Maleficent": "Maleficent (film)",
    "Mamma Mia!": "Mamma Mia! (film)", "Man of Steel": "Man of Steel (film)", "Mary Poppins": "Mary Poppins (film)",
    "Metropolis": "Metropolis (1927 film)", "Mickey": "Mickey (1918 film)", "Minions": "Minions (film)",
    "Mission: Impossible": "Mission: Impossible (film)", "Mister Roberts": "Mister Roberts (1955 film)", "Moana": "Moana (2016 film)",
    "Mom and Dad": "Mom and Dad (1945 film)", "Moneyball": "Moneyball (film)", "Moonage Daydream": "Moonage Daydream (film)",
    "Moonlight": "Moonlight (2016 film)", "Moonraker": "Moonraker (film)", "Mulan": "Mulan (1998 film)",
    "Murder on the Orient Express": "Murder on the Orient Express (1974 film)", "Mutiny on the Bounty": "Mutiny on the Bounty (1935 film)",
    "My Fair Lady": "My Fair Lady (film)", "Ne Zha": "Ne Zha (2019 film)", "Network": "Network (1976 film)", "Nightcrawler": "Nightcrawler (film)",
    "Nope": "Nope (film)", "Notting Hill": "Notting Hill (film)", "Oceans": "Oceans (film)", "Oldboy": "Oldboy (2003 film)",
    "On Her Majesty's Secret Service": "On Her Majesty's Secret Service (film)", "On Stranger Tides": "Pirates of the Caribbean: On Stranger Tides",
    "Oppenheimer": "Oppenheimer (film)", "Outland": "Outland (film)", "Pacific Rim": "Pacific Rim (film)",
    "Paradise Lost": "Paradise Lost: The Child Murders at Robin Hood Hills", "Parasite": "Parasite (2019 film)", "Past Lives": "Past Lives (film)",
    "Persepolis": "Persepolis (film)", "Peter Pan": "Peter Pan (1953 film)", "Philadelphia": "Philadelphia (film)",
    "Pinocchio": "Pinocchio (1940 film)", "Platoon": "Platoon (film)", "Police Story": "Police Story (1985 film)", "Pontypool": "Pontypool (film)",
    "Predestination": "Predestination (film)", "Pride & Prejudice": "Pride & Prejudice (2005 film)", "Primal Fear": "Primal Fear (film)",
    "Primer": "Primer (film)", "Prisoners": "Prisoners (2013 film)", "Prospect": "Prospect (film)", "Psycho": "Psycho (1960 film)",
    "Puss in Boots": "Puss in Boots (2011 film)", "Quo Vadis": "Quo Vadis (1951 film)", "Raw": "Raw (film)",
    "Ready Player One": "Ready Player One (film)", "REC": "Rec (film)", "Red River": "Red River (1948 film)", "Rio Bravo": "Rio Bravo (film)",
    "Robin Hood": "Douglas Fairbanks in Robin Hood", "Rocketman": "Rocketman (film)", "Roma": "Roma (2018 film)",
    "Rosemary's Baby": "Rosemary's Baby (film)", "Rush Hour": "Rush Hour (1998 film)", "Samson and Delilah": "Samson and Delilah (1949 film)",
    "San Andreas": "San Andreas (film)", "San Francisco": "San Francisco (1936 film)", "Scream": "Scream (1996 film)",
    "See How They Run": "See How They Run (2022 film)", "Senna": "Senna (film)", "Sense and Sensibility": "Sense and Sensibility (1995 film)",
    "Serenity": "Serenity (2005 film)", "Sergeant York": "Sergeant York (film)", "Shane": "Shane (film)", "Shazam!": "Shazam! (film)",
    "Shoah": "Shoah (film)", "Shoplifters": "Shoplifters (film)", "Shutter Island": "Shutter Island (film)", "Signs": "Signs (film)",
    "Sleepy Hollow": "Sleepy Hollow (film)", "Slither": "Slither (2006 film)",
    "Snow White and the Seven Dwarfs": "Snow White and the Seven Dwarfs (film)", "Snowden": "Snowden (film)", "Society": "Society (film)",
    "South Pacific": "South Pacific (1958 film)", "Spartacus": "Spartacus (film)", "Spectre": "Spectre (2015 film)",
    "Spider-Man": "Spider-Man (2002 film)", "Stagecoach": "Stagecoach (1939 film)", "Stand by Me": "Stand by Me (film)",
    "Star Wars": "Star Wars (film)", "Stardust": "Stardust (2007 film)", "Stargate": "Stargate (film)", "Suicide Squad": "Suicide Squad (2016 film)",
    "Swiss Family Robinson": "Swiss Family Robinson (1960 film)", "The Age of Innocence": "The Age of Innocence (1993 film)",
    "The Amazing Spider-Man": "The Amazing Spider-Man (film)", "The Artist": "The Artist (film)", "The Avengers": "The Avengers (2012 film)",
    "The Batman": "The Batman (film)", "The Blind Side": "The Blind Side (film)", "The Bourne Identity": "The Bourne Identity (2002 film)",
    "The Bourne Ultimatum": "The Bourne Ultimatum (film)", "The Brothers Grimm": "The Brothers Grimm (film)",
    "The Color Out of Space": "Color Out of Space (film)", "The Constant Gardener": "The Constant Gardener (film)", "The Cove": "The Cove (film)",
    "The Craft": "The Craft (film)", "The Crow": "The Crow (1994 film)", "The Endless": "The Endless (film)",
    "The English Patient": "The English Patient (film)", "The Fall": "The Fall (2006 film)", "The Farewell": "The Farewell (2019 film)",
    "The Fast and the Furious": "The Fast and the Furious (2001 film)", "The Fault in Our Stars": "The Fault in Our Stars (film)",
    "The Favourite": "The Favourite (2018 film)", "The Fellowship of the Ring": "The Lord of the Rings: The Fellowship of the Ring",
    "The Firm": "The Firm (1993 film)", "The Flash": "The Flash (film)", "The Fly": "The Fly (1986 film)",
    "The Four Horsemen of the Apocalypse": "The Four Horsemen of the Apocalypse (1921 film)", "The French Connection": "The French Connection (film)",
    "The Girl on the Train": "The Girl on the Train (2016 film)", "The Girl with All the Gifts": "The Girl with All the Gifts (film)",
    "The Golden Compass": "The Golden Compass (film)", "The Great Escape": "The Great Escape (film)",
    "The Greatest Show on Earth": "The Greatest Show on Earth (film)", "The Green Knight": "The Green Knight (film)",
    "The Green Mile": "The Green Mile (film)", "The Haunting": "The Haunting (1963 film)", "The Host": "The Host (2006 film)",
    "The Hound of the Baskervilles": "The Hound of the Baskervilles (1959 film)", "The Hunger Games": "The Hunger Games (film)",
    "The Ides of March": "The Ides of March (2011 film)", "The Incredible Hulk": "The Incredible Hulk (film)",
    "The Innocents": "The Innocents (1961 film)", "The Insider": "The Insider (film)", "The Jinx": "The Jinx (TV series)",
    "The Jungle Book": "The Jungle Book (1967 film)", "The Killer": "The Killer (1989 film)", "The Lake House": "The Lake House (film)",
    "The Last Dance": "The Last Dance (miniseries)", "The Lighthouse": "The Lighthouse (2019 film)",
    "The Lincoln Lawyer": "The Lincoln Lawyer (film)", "The Little Mermaid": "The Little Mermaid (1989 film)",
    "The Longest Day": "The Longest Day (film)", "The Maltese Falcon": "The Maltese Falcon (1941 film)",
    "The Man with the Golden Gun": "The Man with the Golden Gun (film)", "The Manchurian Candidate": "The Manchurian Candidate (1962 film)",
    "The Master": "The Master (2012 film)", "The Maze Runner": "The Maze Runner (film)", "The Merry Widow": "The Merry Widow (1934 film)",
    "The Miracle Man": "The Miracle Man (1919 film)", "The Mist": "The Mist (film)", "The Mummy (1999)": "The Mummy (1999 film)",
    "The Net": "The Net (1995 film)", "The NeverEnding Story": "The NeverEnding Story (film)", "The New Mutants": "The New Mutants (film)",
    "The Odd Couple": "The Odd Couple (film)", "The Odyssey": "The Odyssey (2026 film)", "The Others": "The Others (2001 film)",
    "The Pelican Brief": "The Pelican Brief (film)", "The Perks of Being a Wallflower": "The Perks of Being a Wallflower (film)",
    "The Phantom of the Opera": "The Phantom of the Opera (2004 film)", "The Philadelphia Story": "The Philadelphia Story (film)",
    "The Pianist": "The Pianist (2002 film)", "The Platform": "The Platform (film)", "The Poseidon Adventure": "The Poseidon Adventure (1972 film)",
    "The Post": "The Post (film)", "The Power of the Dog": "The Power of the Dog (film)", "The Proposal": "The Proposal (2009 film)",
    "The Raid": "The Raid (2011 film)", "The Red Shoes": "The Red Shoes (1948 film)", "The Revenant": "The Revenant (2015 film)",
    "The Ring": "The Ring (2002 film)", "The Ritual": "The Ritual (2017 film)", "The Robe": "The Robe (film)",
    "The Salesman": "The Salesman (2016 film)", "The Sea Hawk": "The Sea Hawk (1924 film)", "The Shining": "The Shining (film)",
    "The Silence of the Lambs": "The Silence of the Lambs (film)", "The Sorcerer's Apprentice": "The Sorcerer's Apprentice (2010 film)",
    "The Sound of Music": "The Sound of Music (film)", "The Spy Who Loved Me": "The Spy Who Loved Me (film)",
    "The Staircase": "The Staircase (French miniseries)", "The Suicide Squad": "The Suicide Squad (film)",
    "The Ten Commandments": "The Ten Commandments (1956 film)", "The Theory of Everything": "The Theory of Everything (2014 film)",
    "The Thin Blue Line": "The Thin Blue Line (1988 film)", "The Thing": "The Thing (1982 film)",
    "The Time Traveler's Wife": "The Time Traveler's Wife (film)", "The Town": "The Town (2010 film)", "The Village": "The Village (2004 film)",
    "The Void": "The Void (2016 film)", "The Whale": "The Whale (2022 film)", "The Witch": "The Witch (2015 film)",
    "The Wolverine": "The Wolverine (film)", "Thor": "Thor (film)", "Thunderball": "Thunderball (film)",
    "Tinker Tailor Soldier Spy": "Tinker Tailor Soldier Spy (film)", "Titanic": "Titanic (1997 film)",
    "To All the Boys I've Loved Before": "To All the Boys I've Loved Before (film)", "To Kill a Mockingbird": "To Kill a Mockingbird (film)",
    "Transformers": "Transformers (film)", "Troy": "Troy (film)", "Twilight": "Twilight (2008 film)", "Twisters": "Twisters (film)",
    "Unconquered": "Unconquered (1947 film)", "Underwater": "Underwater (film)", "Up": "Up (2009 film)", "Upgrade": "Upgrade (film)",
    "Vertigo": "Vertigo (film)", "War of the Worlds": "War of the Worlds (2005 film)", "Warm Bodies": "Warm Bodies (film)",
    "West Side Story": "West Side Story (1961 film)", "White Christmas": "White Christmas (film)",
    "Who's Afraid of Virginia Woolf?": "Who's Afraid of Virginia Woolf? (film)", "Wicked": "Wicked (2024 film)", "Wild Tales": "Wild Tales (film)",
    "Wind River": "Wind River (film)", "Wings": "Wings (1927 film)", "Wonder Woman": "Wonder Woman (2017 film)", "Woodstock": "Woodstock (film)",
    "World War Z": "World War Z (film)", "X": "X (2022 film)", "X-men": "X-Men (film)", "X2": "X2 (film)", "Yesterday": "Yesterday (2019 film)",
    "You Can't Take It with You": "You Can't Take It with You (film)", "You Only Live Twice": "You Only Live Twice (film)"
  },
  "Television": {
    "24": "24 (TV series)", "Alias": "Alias (TV series)", "Another World": "Another World (TV series)", "Atlanta": "Atlanta (TV series)",
    "Band of Brothers": "Band of Brothers (miniseries)", "Barry": "Barry (TV series)",
    "Battlestar Galactica": "Battlestar Galactica (2004 TV series)", "Borgen": "Borgen (TV series)", "Chernobyl": "Chernobyl (miniseries)",
    "Community": "Community (TV series)", "Dallas": "Dallas (TV series)", "Deadwood": "Deadwood (TV series)", "Dexter": "Dexter (TV series)",
    "Dynasty": "Dynasty (1981 TV series)", "ER": "ER (TV series)", "Fargo": "Fargo (TV series)", "Firefly": "Firefly (TV series)",
    "Friday Night Lights": "Friday Night Lights (TV series)", "Girls": "Girls (TV series)", "Hannibal": "Hannibal (TV series)",
    "Homeland": "Homeland (TV series)", "House": "House (TV series)", "House of Cards": "House of Cards (American TV series)",
    "La Madrastra": "La madrastra (2005 TV series)", "Lost": "Lost (TV series)", "Louie": "Louie (American TV series)",
    "M*a*s*h": "M*A*S*H (TV series)", "Oz": "Oz (TV series)", "Roots": "Roots (1977 miniseries)", "Severance": "Severance (TV series)",
    "Sherlock": "Sherlock (TV series)", "Six Feet Under": "Six Feet Under (TV series)", "Succession": "Succession (TV series)",
    "Survivor": "Survivor (American TV series)", "Taxi": "Taxi (TV series)", "The Bear": "The Bear (TV series)", "The Crown": "The Crown (TV series)",
    "The Good Doctor": "The Good Doctor (American TV series)", "The Handmaid's Tale": "The Handmaid's Tale (TV series)",
    "The Haunting": "The Haunting (TV anthology)", "The Last of Us": "The Last of Us (TV series)", "The Leftovers": "The Leftovers (TV series)",
    "The Morning Show": "The Morning Show (American TV series)", "The Office": "The Office (American TV series)",
    "The Queen's Gambit": "The Queen's Gambit (miniseries)", "The Returned": "The Returned (French TV series)", "Watchmen": "Watchmen (TV series)"
  },
  "Music": {
    "Alabama": "Alabama (band)", "Chicago": "Chicago (band)", "Drake": "Drake (musician)", "Eagles": "Eagles (band)", "Foreigner": "Foreigner (band)",
    "Genesis": "Genesis (band)", "Journey": "Journey (band)", "Kiss": "Kiss (band)", "Nirvana": "Nirvana (band)", "Oasis": "Oasis (band)",
    "Pink": "Pink (singer)", "Prince": "Prince (musician)", "Queen": "Queen (band)", "Roberto Carlos": "Roberto Carlos (singer)",
    "Santana": "Santana (band)", "Usher": "Usher (musician)"
  },
  "Companies": {
    "Adobe": "Adobe Inc.", "Alibaba": "Alibaba Group", "Alphabet": "Alphabet Inc.", "Amazon": "Amazon (company)", "Apple": "Apple Inc.",
    "Batteries": "Electric battery", "Brookfield": "Brookfield Corporation", "BYD": "BYD Company", "Caterpillar": "Caterpillar Inc.",
    "CBRE": "CBRE Group", "Chevron": "Chevron Corporation", "Coca-Cola": "The Coca-Cola Company", "Defense systems": "Arms industry",
    "Developer tools": "Programming tool", "Diagnostics": "Medical diagnosis", "Electrical systems": "Electric power system",
    "Ford": "Ford Motor Company", "Foundries": "Foundry model", "Industrial machinery": "Machine industry", "Live entertainment": "Performing arts",
    "Logic chips": "Integrated circuit", "Memory": "Computer memory", "Merchant fleets": "Merchant navy", "Micron": "Micron Technology",
    "National City Bank": "Citibank", "Nike": "Nike, Inc.", "Oracle": "Oracle Corporation", "Ørsted": "Ørsted (company)",
    "Pharmaceutical research": "Drug development", "Philip Morris": "Philip Morris International", "Property services": "Property management",
    "RCA": "RCA Corporation", "RTX": "RTX Corporation", "Shell": "Shell plc", "Snap": "Snap Inc.", "Social networks": "Social networking service",
    "Stripe": "Stripe, LLC", "Stryker": "Stryker Corporation", "T-Mobile": "T-Mobile US", "Tesla": "Tesla, Inc.",
    "Undersea cables": "Submarine communications cable", "UPS": "United Parcel Service", "Vinci": "Vinci SA", "Visa": "Visa Inc."
  },
  "Literature": {
    "Alcoholics Anonymous": "The Big Book (Alcoholics Anonymous)", "All Creatures Great and Small": "All Creatures Great and Small (franchise)",
    "American Girl": "American Girl (book series)", "Ariel": "Ariel (poetry collection)", "Arthur": "Arthur Read", "Beloved": "Beloved (novel)",
    "Confessions": "Confessions (Augustine)", "Cosmos": "Cosmos (Sagan book)", "Dune": "Dune (novel)", "Educated": "Educated (memoir)",
    "Emma": "Emma (novel)", "Essays of Michel de Montaigne": "Essays (Montaigne)", "Fear of Flying": "Fear of Flying (novel)",
    "Gone Girl": "Gone Girl (novel)", "Gone with the Wind": "Gone with the Wind (novel)", "Hard Times": "Hard Times (novel)",
    "Henry V": "Henry V (play)", "Howl": "Howl (poem)", "It": "It (novel)", "Jaws": "Jaws (novel)", "Kane and Abel": "Kane and Abel (novel)",
    "Kitchen (キッチン)": "Kitchen (novel)", "Leviathan": "Leviathan (Hobbes book)", "Love Story": "Love Story (novel)",
    "Lust for Life": "Lust for Life (novel)", "Martine": "Martine (character)", "Matilda": "Matilda (novel)",
    "Millennium": "Millennium (novel series)", "Mr. Men and Little Miss": "Mr. Men", "Musashi": "Musashi (novel)", "Noddy": "Noddy (character)",
    "North and South": "North and South (Gaskell novel)", "Pamela": "Pamela; or, Virtue Rewarded", "Perfume (Das Parfum)": "Perfume (novel)",
    "Persuasion": "Persuasion (novel)", "Peter Carey": "Peter Carey (novelist)", "Rebecca": "Rebecca (novel)", "Richard III": "Richard III (play)",
    "SAS": "SAS (novel series)", "Shōgun": "Shōgun (novel)", "Star Wars": "List of Star Wars books", "Sunjata": "Epic of Sundiata",
    "The Alchemist": "The Alchemist (novel)", "The Alchemist (O Alquimista)": "The Alchemist (novel)",
    "The Bermuda Triangle": "The Bermuda Triangle (book)", "The Bourne Identity": "The Bourne Identity (novel)",
    "The Common Reader": "Virginia Woolf", "The Eagle Has Landed": "The Eagle Has Landed (novel)", "The Exorcist": "The Exorcist (novel)",
    "The Girl on the Train": "The Girl on the Train (novel)", "The Godfather": "The Godfather (novel)",
    "The Horse Whisperer": "The Horse Whisperer (novel)", "The Hunger Games": "The Hunger Games (novel)",
    "The Lady of the Lake": "The Lady of the Lake (poem)", "The Notebook": "The Notebook (novel)", "The Outsiders": "The Outsiders (novel)",
    "The Republic": "Republic (Plato)", "The Secret": "The Secret (Byrne book)", "The Shack": "The Shack (Young novel)",
    "The Shining": "The Shining (novel)", "The Story of My Life": "The Story of My Life (biography)",
    "The Young Guard (Молодая гвардия)": "The Young Guard (novel)", "Thomas King": "Thomas King (novelist)", "Twilight": "Twilight (novel series)",
    "Utopia": "Utopia (book)", "Valley of the Dolls": "Valley of the Dolls (novel)"
  },
  "Science Communication": {
    "Brian Cox": "Brian Cox (physicist)"
  },
  "Cities": {
    "Capital Cities": "Capital city", "Port Cities": "Port"
  },
  "Earth Structure": {
    "Geothermal Systems": "Geothermal gradient"
  },
  "South America": {
    "Northern South America": "South America"
  },
  "Writers": {
    "Adonis": "Adonis (poet)", "Edmund Morris": "Edmund Morris (writer)", "Kate Atkinson": "Kate Atkinson (writer)", "Parijat": "Parijat (writer)",
    "Peter Carey": "Peter Carey (novelist)", "Richard Wright": "Richard Wright (author)", "Thomas King": "Thomas King (novelist)",
    "Zhuangzi": "Zhuang Zhou"
  },
  "Philosophy": {
    "Han Feizi": "Han Fei", "Phenomenology": "Phenomenology (philosophy)", "Seneca": "Seneca the Younger", "Zhuangzi": "Zhuang Zhou"
  },
  "Diseases": {
    "Clean Water": "Drinking water", "Environmental Disease": "Environmental disease", "Isolation": "Isolation (health care)",
    "Kuru": "Kuru (disease)", "Plague": "Plague (disease)"
  },
  "Natural Disasters": {
    "Evacuation": "Emergency evacuation", "Liquefaction": "Soil liquefaction"
  },
  "Extinction Events and Extinct Life": {
    "Belemnites": "Belemnitida", "Cave Lion": "Panthera spelaea", "Giant Beaver": "Castoroides", "Ichthyosaurs": "Ichthyosauria",
    "Saturnalia": "Saturnalia tupiniquim", "Tawa": "Tawa hallae"
  },
  "Olympics": {
    "Butterfly": "Butterfly stroke", "Football": "Association football", "Olympia": "Olympia, Greece", "Records": "Olympic record",
    "Rowing": "Rowing (sport)", "Sailing": "Sailing (sport)", "Shooting": "Shooting sports", "Skeleton": "Skeleton (sport)",
    "Snowboard": "Snowboarding", "Trampoline": "Trampolining"
  },
  "Sports": {
    "FIVB World Championship": "FIVB Men's Volleyball World Cup", "Foil": "Foil (fencing)", "Jumps": "Track and field",
    "Kevin McHale": "Kevin McHale (basketball)", "Pool": "Pool (cue sports)", "Rose Bowl": "Rose Bowl Game", "Rugby": "Rugby football",
    "Sabre": "Sabre (fencing)", "Six Nations": "Six Nations Championship", "Sprints": "Sprint (running)", "Throws": "Track and field",
    "Trampoline": "Trampolining", "World Matchplay": "World Matchplay (darts)", "World Records": "List of world records in swimming"
  },
  "Golf": {
    "U.S. Open": "U.S. Open (golf)"
  },
  "Cricket": {
    "1996 World Cup": "1996 Cricket World Cup", "1999 World Cup": "1999 Cricket World Cup", "2011 World Cup": "2011 Cricket World Cup",
    "2015 World Cup": "2015 Cricket World Cup", "James Anderson": "James Anderson (cricketer)", "Steve Smith": "Steve Smith (cricketer)",
    "T20 World Cup": "Men's T20 World Cup", "The Hundred": "The Hundred (cricket)"
  },
  "Cricket National Teams": {
    "Afghanistan": "Afghanistan national cricket team", "Australia": "Australia national cricket team",
    "Bangladesh": "Bangladesh national cricket team", "England": "England cricket team", "India": "India national cricket team",
    "Ireland": "Ireland cricket team", "New Zealand": "New Zealand national cricket team", "Pakistan": "Pakistan national cricket team",
    "South Africa": "South Africa national cricket team", "Sri Lanka": "Sri Lanka national cricket team", "West Indies": "West Indies cricket team",
    "Zimbabwe": "Zimbabwe national cricket team"
  },
  "Soccer": {
    "Arsenal": "Arsenal F.C.", "Barcelona": "FC Barcelona", "Chelsea": "Chelsea F.C.", "Golden Boot": "FIFA World Cup awards",
    "Liverpool": "Liverpool F.C.", "Lyon": "Olympique Lyonnais", "Manager of the Year": "The Best FIFA Football Coach", "Monaco": "AS Monaco FC",
    "Roma": "AS Roma", "World Cup Records": "FIFA World Cup records and statistics", "Xavi": "Xavi (footballer, born 1980)"
  },
  "Premier League": {
    "Golden Boot": "Premier League Golden Boot", "Manager of the Year": "Premier League Manager of the Season"
  },
  "NBA": {
    "All-Star Game": "NBA All-Star Game", "Ben Wallace": "Ben Wallace (basketball)", "Coach of the Year": "NBA Coach of the Year",
    "Defensive Player of the Year": "NBA Defensive Player of the Year", "Finals Most Valuable Player": "NBA Finals Most Valuable Player",
    "Most Improved Player": "NBA Most Improved Player", "Most Valuable Player": "NBA Most Valuable Player",
    "Rookie of the Year": "NBA Rookie of the Year", "Scoring Champion": "List of NBA annual scoring leaders"
  },
  "WNBA": {
    "Coach of the Year": "WNBA Coach of the Year", "Defensive Player of the Year": "WNBA Defensive Player of the Year",
    "Finals Most Valuable Player": "WNBA Finals Most Valuable Player", "Most Valuable Player": "WNBA Most Valuable Player",
    "Rookie of the Year": "WNBA Rookie of the Year"
  },
  "NFL": {
    "Coach of the Year": "List of NFL Coach of the Year awards", "Comeback Player of the Year": "List of NFL Comeback Player of the Year awards",
    "Defensive Player of the Year": "List of NFL Defensive Player of the Year awards",
    "Most Valuable Player": "List of NFL Most Valuable Player awards", "Willie Brown": "Willie Brown (American football)"
  },
  "Major League Baseball": {
    "All-Star Game": "Major League Baseball All-Star Game", "Comeback Player of the Year": "Major League Baseball Comeback Player of the Year Award",
    "Manager of the Year": "Major League Baseball Manager of the Year Award",
    "Most Valuable Player": "Major League Baseball Most Valuable Player Award", "Perfect Game": "Perfect game (baseball)",
    "Reliever of the Year": "Major League Baseball Reliever of the Year Award",
    "Rookie of the Year": "Major League Baseball Rookie of the Year Award", "We Are Family": "1979 Pittsburgh Pirates season"
  },
  "U.S. Political History": {
    "Campaign Finance": "Campaign finance in the United States", "Constitution Party": "Constitution Party (United States)",
    "Constitutional Amendments": "List of amendments to the Constitution of the United States", "Credit Mobilier": "Crédit Mobilier scandal",
    "Democratic Party": "Democratic Party (United States)", "Electoral College": "United States Electoral College",
    "George Mitchell": "George J. Mitchell", "George Norris": "George W. Norris", "Green Party": "Green Party of the United States",
    "Libertarian Party": "Libertarian Party (United States)", "Lobbying and Influence": "Lobbying in the United States",
    "Party Leaders": "Party leaders of the United States Senate", "People's Party": "Populist Party (United States)",
    "Progressive Party": "Bull Moose Party", "Republican Party": "Republican Party (United States)",
    "Senate Committees": "List of United States Senate committees", "Whig Party": "Whig Party (United States)", "Whitewater": "Whitewater controversy"
  },
  "World Political History": {
    "Alexander Mackenzie": "Alexander Mackenzie (politician)", "Devolution": "Devolution in the United Kingdom",
    "Division and Reunification": "German reunification", "Economic Liberalization": "Economic liberalisation in India",
    "Economic Miracle": "Japanese economic miracle", "Fifth Republic": "French Fifth Republic", "John Thompson": "John Sparrow David Thompson",
    "Marquess of Salisbury": "Robert Gascoyne-Cecil, 3rd Marquess of Salisbury",
    "Negotiated Transition": "Negotiations to end apartheid in South Africa", "Postwar Constitution": "Constitution of Japan",
    "Sadi Carnot": "Sadi Carnot (statesman)", "Sharpeville": "Sharpeville massacre"
  },
  "Human Evolution and Culture": {
    "Clothing": "History of clothing and textiles", "Fire": "Control of fire by early humans", "Hunting": "Hunting hypothesis"
  },
  "War History": {
    "Afghan Civil War": "Afghan Civil War (1992–1996)", "Afghan War": "War in Afghanistan (2001–2021)", "Air Power": "Airpower",
    "Anarchy": "The Anarchy", "Anglo-Afghan Wars": "First Anglo-Afghan War", "Anglo-French Wars": "First Hundred Years' War",
    "Anglo-Maratha Wars": "Second Anglo-Maratha War", "Anglo-Sikh Wars": "First Anglo-Sikh War", "Arab–Israeli War": "1948 Arab–Israeli War",
    "Atomic Bombings": "Atomic bombings of Hiroshima and Nagasaki", "Battle of Breitenfeld": "Battle of Breitenfeld (1631)",
    "Battle of Dunbar": "Battle of Dunbar (1650)", "Battle of Lützen": "Battle of Lützen (1632)", "Battle of Mogadishu": "Battle of Mogadishu (1993)",
    "Battle of Northampton": "Battle of Northampton (1460)", "Battle of Preston": "Battle of Preston (1648)",
    "Blockade of Germany": "Blockade of Germany (1914–1919)", "Cameroonian Civil War": "Anglophone Crisis",
    "Castilian Civil War": "Castilian Civil War of 1351–1369", "Chadian Civil War": "Chadian Civil War (1965–1979)",
    "Colombian Civil War": "Colombian Civil War (1860–1862)", "Dacian Wars": "Trajan's Dacian Wars", "Danish Intervention": "Thirty Years' War",
    "Deluge": "Deluge (history)", "Dungan Revolt": "Dungan Revolt (1862–1877)", "East African Campaign": "East African campaign (World War I)",
    "Egyptian Revolution": "2011 Egyptian revolution", "Egyptian–Ottoman War": "Egyptian–Ottoman War (1831–1833)",
    "End of World War II": "End of World War II in Europe", "Fall of Berlin": "Battle of Berlin", "Fitna": "First Fitna",
    "French Civil Wars": "French Wars of Religion", "French Intervention": "Thirty Years' War",
    "French Intervention in Mexico": "Second French intervention in Mexico", "Greek–Turkish War": "Greco-Turkish War (1919–1922)",
    "Iraq Insurgency": "Iraqi insurgency (2003–2011)", "Italian Campaign": "Italian campaign (World War II)",
    "Italian Front": "Italian front (World War I)", "Italian Wars of Independence": "Unification of Italy",
    "Kyrgyz Revolution": "2010 Kyrgyz Revolution", "Latin American Wars of Independence": "Spanish American wars of independence",
    "Libyan Civil War": "Libyan civil war (2011)", "Lombard Wars": "Kingdom of the Lombards", "Mongolian Revolution": "Mongolian Revolution of 1921",
    "Moroccan Crises": "First Moroccan Crisis", "Nicaraguan Civil War": "Nicaraguan Civil War (1926–1927)",
    "Ottoman–Mamluk War": "Ottoman–Mamluk War (1516–1517)", "Peruvian Civil War": "Peruvian Civil War of 1884–1885", "Sacred War": "Third Sacred War",
    "Scottish Civil War": "Scotland in the Wars of the Three Kingdoms", "Sicilian Campaign": "Allied invasion of Sicily",
    "Siege of Jerusalem": "Siege of Jerusalem (70 CE)", "Siege of Orleans": "Siege of Orléans (1428–1429)", "Siege of Paris": "The Fronde",
    "Siege of Vienna": "Siege of Vienna (1529)", "Social War": "Social War (357–355 BC)", "Sudanese Civil Wars": "Second Sudanese Civil War",
    "Swedish Intervention": "Thirty Years' War", "Syrian Revolt": "Great Syrian Revolt", "Taiwan Strait Crises": "First Taiwan Strait Crisis",
    "Tribal Warfare": "Ritual warfare", "War in Afghanistan": "War in Afghanistan (2001–2021)", "White Terror": "First White Terror",
    "Years of Lead": "Years of Lead (Italy)", "Yemeni Civil War": "Yemeni civil war (2014–present)"
  },
  "Indian Premier League": {
    "Emerging Player of the Year": "List of Indian Premier League awards", "Fair Play Award": "List of Indian Premier League awards",
    "Most Valuable Player": "List of Indian Premier League awards"
  },
  "Disaster Risk and Recovery": {
    "Reconstruction": "Emergency management"
  },
  "Southeast Asia": {
    "Colonial Period": "European colonisation of Southeast Asia"
  },
  "Major League Soccer": {
    "Manager of the Year": "Sigi Schmid Coach of the Year Award"
  },
  "Inventions": {
    "Ancient Inventions": "Timeline of historic inventions"
  },
  "House": {
    "Early House": "United States House of Representatives", "Modern House": "United States House of Representatives"
  },
  "Senate": {
    "Early Senate": "United States Senate", "Modern Senate": "United States Senate"
  },
  "Tennis": {
    "Grand Slam Tournaments": "Grand Slam (tennis)"
  },
  "CDC": {
    "Injury Prevention": "Injury prevention"
  },
  "NIH": {
    "Cancer Moonshot": "21st Century Cures Act", "Nursing Research": "Nursing research"
  },
  "WHO": {
    "African Region": "List of WHO regions", "Director-General": "Director-General of the World Health Organization",
    "Eastern Mediterranean Region": "WHO Regional Office for the Eastern Mediterranean", "European Region": "List of WHO regions",
    "Executive Board": "World Health Organization", "Member States": "World Health Organization",
    "Region of the Americas": "Pan American Health Organization", "Regional Offices": "List of WHO regions",
    "South-East Asia Region": "List of WHO regions", "Western Pacific Region": "List of WHO regions", "WHO Constitution": "World Health Organization",
    "WHO Emergency Committee": "Public health emergency of international concern"
  },
  "CDC Offices": {
    "CDC Washington Office": "Centers for Disease Control and Prevention",
    "Office of Budget and Policy Analysis": "Centers for Disease Control and Prevention",
    "Office of Communications": "Centers for Disease Control and Prevention",
    "Office of Laboratory Science and Safety": "Centers for Disease Control and Prevention",
    "Office of Minority Health and Health Equity": "Centers for Disease Control and Prevention",
    "Office of Policy, Performance, and Evaluation": "Centers for Disease Control and Prevention",
    "Office of Public Health Data, Surveillance, and Technology": "Centers for Disease Control and Prevention",
    "Office of Readiness and Response": "Centers for Disease Control and Prevention",
    "Office of Strategy and Innovation": "Centers for Disease Control and Prevention",
    "Office of the Chief of Staff": "Centers for Disease Control and Prevention",
    "Office of the Chief Operating Officer": "Centers for Disease Control and Prevention"
  },
  "Office of the Director and Offices": {
    "Office of Autoimmune Disease Research": "National Institutes of Health",
    "Office of Behavioral and Social Sciences Research": "National Institutes of Health",
    "Office of Data Science Strategy": "National Institutes of Health", "Office of Disease Prevention": "National Institutes of Health",
    "Office of Intramural Research": "National Institutes of Health", "Office of Portfolio Analysis": "National Institutes of Health",
    "Office of Science Policy": "National Institutes of Health", "Office of the Director": "National Institutes of Health"
  }
};

/** The checked article for an ambiguous topic. Undefined means its label is a good title. */
export function mappedTopicArticle(path: readonly string[]) {
  const label = path.at(-1)!.trim();
  for (let index = path.length - 2; index >= 0; index--) {
    if (!Object.hasOwn(TOPIC_ARTICLES, path[index])) continue;
    const articles = TOPIC_ARTICLES[path[index]];
    if (Object.hasOwn(articles, label)) return articles[label];
  }
}

const TEAM_BRANCHES = new Set(["NBA", "WNBA", "NFL", "Major League Baseball", "Premier League", "La Liga", "Bundesliga", "Serie A",
  "Ligue 1", "Major League Soccer", "Indian Premier League", "Cricket National Teams"]);
const TEAM_PERIOD = /\b(?:Era|Years|Dynasty|Rebuild|Championships?|Move|Core|Return|Final|Rebrand|Arrival|Teams|Status)$|^(?:Early Test Cricket|Perfect Season|1979 Defense|\d{4} Pennant)$/;
const LEAGUE_PERIOD = /^(?:Founding(?: and Early)? Years|Founding Season|Early Franchise Era|Modern(?: Global| Analytics)? Era|Global (?:Expansion|Growth)|Professional Expansion)$/;
const WAR_SUBTOPIC = /^(?:Origins and Causes|Participants and Alliances|Major Battles and Campaigns|Civilian Life and Home Fronts|Treaties and Outcomes|Memory and Legacy)$/;

/** The team, league, sport, war or body that a generic label such as "Modern Era" describes. */
export function subtopicSubject(path: readonly string[]) {
  const label = path.at(-1)!.trim();
  const parent = path.at(-2);
  if (WAR_SUBTOPIC.test(label) && path.includes("War History")) return path.slice(0, -1);
  if (parent === "World Health Assembly Sessions") return ["World Health Assembly"];
  if (!path.includes("Sports")) return;
  if (/^Greatest .*s$/.test(label)) return path.slice(0, -1);
  if (!TEAM_BRANCHES.has(path.at(-3) ?? "") || parent === "Best Players" || parent === "Awards") return;
  if (parent === "History") return LEAGUE_PERIOD.test(label) ? path.slice(0, -2) : undefined;
  if (TEAM_PERIOD.test(label)) return path.slice(0, -1);
}

// Titles built from a state or country name that Wikipedia shares with another place.
const PLACE_ARTICLES: Readonly<Record<string, string>> = {
  "History of Georgia": "History of Georgia (U.S. state)", "History of New York": "History of New York (state)",
  "History of Washington": "History of Washington (state)", "Politics of Ireland": "Politics of the Republic of Ireland"
};

export function placeArticle(subject: "History" | "Politics", place: string) {
  const title = subject + " of " + place;
  return PLACE_ARTICLES[title] ?? title;
}
