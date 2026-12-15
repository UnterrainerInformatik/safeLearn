# SafeLearn Exercise Specification for AI

Rules:
- load `presentation.md`
## Purpose of an Exercise Slide-Set
- Teacher stands in front of projector or digital whiteboard
- Teacher leads through the slides explaining what is happening
- The Slides should stop at important key-places for the teacher to explain verbally and in depth
- The pupils work on their laptop and write or copy the code from the slides on their own computer
- The teacher waits on several occasions for the pupils to catch up
- At the end of the lesson, every pupil will have their own, slightly different, version of the code
## What we need for this to work
- A starter-code, which can be either
	- A detailed instructions on how to set up a new repository with the tools at hand
		- You can assume that every pupil knows:
			- Git
			- GitHub
			- Docker
			- DockerHub
			- The programming language in question
			- The mainstream-IDE of the programming language in question
			- Starter-pages like `code.quarkus.io` or `Spring Boot`
	- A startup repository, that each pupil can clone
		- You can assume that:
			- I have a GitHub repository and a user for that
			- Every pupil can access that
		- So just put the code where the instance's conventions say (default: a folder `code` beside the deck) and I'll see to the rest
		- I will replace the link to the starter-repository with the real one later on
- A presentation that adheres to the above principles
- A end-code for the pupils to check against
	- This will be in the same repository as the starter-code (if any)
	- This can be a branch (named `final-code`) in the starter-code (if any)