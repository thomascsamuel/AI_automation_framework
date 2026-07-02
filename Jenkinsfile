pipeline {
    agent {
        // You can switch to a docker agent to run this directly in the Docker container we just built
        // docker {
        //     image 'mcr.microsoft.com/playwright:v1.40.0-jammy'
        //     args '-u root'
        // }
        any
    }

    environment {
        // These should be configured in Jenkins Credentials
        MIDSCENE_MODEL_API_KEY = credentials('midscene-api-key')
        LT_USERNAME = credentials('lambdatest-username')
        LT_ACCESS_KEY = credentials('lambdatest-access-key')
        
        HEADLESS = 'true'
        TEST_ENV = 'sit'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                sh 'npm ci || npm install'
            }
        }

        stage('Run Tests') {
            steps {
                // Example: Running web tests for DEMOQA project in SIT environment
                sh 'npx tsx run-test-suite.ts DEMOQA web sit'
            }
        }
    }

    post {
        always {
            // Future: Archive Midscene HTML reports and the custom JSON report we are building
            archiveArtifacts artifacts: 'midscene_run/**/*.html, reports/*.json', allowEmptyArchive: true
        }
        success {
            echo 'Test suite completed successfully!'
        }
        failure {
            echo 'Test suite failed! Check the archived reports.'
        }
    }
}
