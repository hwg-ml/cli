# HWG ML CLI

This cli is meant to make your life easier when participating in the [C29331 Machine Learning](https://h4hn.de/courses/c29331-machine-learning) course.

You can run the cli either with an activated environment or using uv:
```sh
# with activated environment
hwg-ml
# without activated environment
uv run hwg-ml
```


Here are the most important commands:

```sh
# updates your local exercise folder
hwg-ml exercises update

# updates your local lectures folder
hwg-ml lectures update
```

## Project submission

Configure the access token provided for the submission platform once:

```sh
hwg-ml config init --token YOUR_TOKEN
```

The token is saved in your local CLI configuration. You can check the configured
server and whether a token is set with:

```sh
hwg-ml config show
```

Submit a project directory or a single file:

```sh
hwg-ml submit path/to/project
hwg-ml submit path/to/project.zip
```